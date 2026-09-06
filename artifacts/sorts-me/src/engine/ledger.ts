import { localDb, SortsMeDatabase } from './db';
import { defaultParserRegistry, ParserRegistry } from './parsers';
import { computeNotificationHash, findExistingDuplicate, mergeDuplicateTransaction } from './dedup';
import { normalizeMerchant, resolveCategory, isRecurringTransaction } from './categorizer';
import type {
  BalanceSummary,
  RawNotification,
  TodaySummary,
  Transaction,
  UserSettings,
} from './types';

export class TransactionLedger {
  constructor(
    private db: SortsMeDatabase = localDb,
    private parserRegistry: ParserRegistry = defaultParserRegistry
  ) {}

  /**
   * Core notification ingestion pipeline.
   * Runs end-to-end:
   * Raw Notification -> Parse -> Deduplicate -> Classify -> Persist
   */
  async ingestNotification(raw: RawNotification): Promise<{
    transaction: Transaction | null;
    isDuplicate: boolean;
    status: string;
  }> {
    // 1. Idempotency Check on Raw Notification Hash
    const hash = raw.contentHash || computeNotificationHash(raw);
    const existingRaw = await this.db.getRawNotificationByHash(hash);
    if (existingRaw) {
      return { transaction: null, isDuplicate: true, status: 'duplicate_raw_notification' };
    }

    // Persist raw notification
    await this.db.insertRawNotification({
      ...raw,
      contentHash: hash,
      processingStatus: 'pending',
      parserVersion: 1,
    });

    // 2. Parse Raw Notification with user currency fallback
    const settings = await this.db.getSettings();
    const { candidate, sourceName } = this.parserRegistry.parse(raw, settings.currency);
    if (!candidate) {
      await this.db.insertRawNotification({
        ...raw,
        contentHash: hash,
        processingStatus: 'ignored',
        parserVersion: 1,
      });
      return { transaction: null, isDuplicate: false, status: 'unparsed_or_promotional' };
    }

    // 3. Deduplication Check against recent transactions (last 100)
    const recentTransactions = await this.db.getRecentTransactions(100);
    const duplicateMatch = findExistingDuplicate(candidate, recentTransactions);

    if (duplicateMatch) {
      // Merge richer info into existing transaction
      const merged = mergeDuplicateTransaction(duplicateMatch, candidate, sourceName);
      await this.db.saveTransaction(merged);

      await this.db.insertRawNotification({
        ...raw,
        contentHash: hash,
        processingStatus: 'processed',
        parserVersion: 1,
      });

      this.notifyUpdate();
      return { transaction: merged, isDuplicate: true, status: 'merged_duplicate' };
    }

    // 4. Merchant Normalization & Categorization
    const userRules = await this.db.getCategoryRules();
    const normalizedMerchant = normalizeMerchant(candidate.merchant);
    const category = resolveCategory(normalizedMerchant, candidate.type, candidate.notes, userRules);
    const isRecurring = candidate.isRecurring || isRecurringTransaction(candidate);

    // 5. Generate Ledger Transaction
    const newTxn: Transaction = {
      id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      idempotencyKey: `idemp_${candidate.referenceId || hash}`,
      source: sourceName,
      sourcePackage: raw.packageName,
      direction: candidate.direction,
      type: candidate.type,
      amount: candidate.amount,
      currency: candidate.currency,
      merchant: normalizedMerchant,
      category,
      transactionTimestamp: candidate.timestamp,
      detectionTimestamp: Date.now(),
      referenceId: candidate.referenceId,
      accountHint: candidate.accountHint,
      paymentMethod: candidate.paymentMethod,
      confidence: candidate.confidence,
      status: candidate.confidence === 'needs_review' ? 'needs_review' : 'confirmed',
      rawNotificationId: raw.id,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isRecurring,
      notes: candidate.notes,
    };

    // Save transaction to local database
    await this.db.saveTransaction(newTxn);

    // Mark raw notification processed
    await this.db.insertRawNotification({
      ...raw,
      contentHash: hash,
      processingStatus: 'processed',
      parserVersion: 1,
    });

    this.notifyUpdate();
    return { transaction: newTxn, isDuplicate: false, status: 'created' };
  }

  // ------------------------------------------------------------------------
  // Financial Calculations & Queries
  // ------------------------------------------------------------------------

  /**
   * Calculates overall balance strictly from the database ledger:
   * Current Tracked Balance = Starting Balance + Total Income - Total Expenses
   */
  async getBalanceSummary(): Promise<BalanceSummary> {
    const settings = await this.db.getSettings();
    const activeCurrency = settings.currency || 'INR';
    const transactions = await this.db.getAllTransactions();

    let totalIncome = 0;
    let totalExpense = 0;
    let totalTransfers = 0;

    for (const txn of transactions) {
      if (txn.status === 'ignored') continue;

      // Only count transactions belonging to the active currency
      // Past country currency transactions stay preserved in their original currency
      const txnCurrency = txn.currency || 'INR';
      if (txnCurrency === activeCurrency) {
        if (txn.type === 'income') {
          totalIncome += txn.amount;
        } else if (txn.type === 'expense') {
          totalExpense += txn.amount;
        } else if (txn.type === 'transfer') {
          totalTransfers += txn.amount;
        }
      }
    }

    const currentBalance = settings.startingBalance + totalIncome - totalExpense;

    return {
      startingBalancePaise: settings.startingBalance,
      totalIncomePaise: totalIncome,
      totalExpensePaise: totalExpense,
      totalTransfersPaise: totalTransfers,
      currentBalancePaise: currentBalance,
    };
  }

  /**
   * Calculates spending summary for a given day (midnight to midnight local time).
   */
  async getDaySummary(targetDate: Date = new Date()): Promise<TodaySummary> {
    const settings = await this.db.getSettings();
    const activeCurrency = settings.currency || 'INR';
    const all = await this.db.getAllTransactions();

    const year = targetDate.getFullYear();
    const month = targetDate.getMonth();
    const day = targetDate.getDate();

    const startOfDay = new Date(year, month, day, 0, 0, 0, 0).getTime();
    const endOfDay = new Date(year, month, day, 23, 59, 59, 999).getTime();

    const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isToday = new Date().toDateString() === targetDate.toDateString();

    const dayTxns = all.filter(
      (txn) => txn.transactionTimestamp >= startOfDay && txn.transactionTimestamp <= endOfDay
    );

    let calculatedSpent = 0;
    let calculatedIncome = 0;

    for (const txn of dayTxns) {
      const txnCurrency = txn.currency || 'INR';
      if (txnCurrency === activeCurrency) {
        if (txn.type === 'expense') calculatedSpent += txn.amount;
        if (txn.type === 'income') calculatedIncome += txn.amount;
      }
    }

    // If viewing Today and an explicit manual override was saved in Edit, respect it
    const spentPaise = isToday && settings.spentTodayOverride !== undefined
      ? settings.spentTodayOverride
      : calculatedSpent;

    const budgetPaise = settings.dailyBudget;
    const remainingPaise = Math.max(budgetPaise - spentPaise, 0);
    const progress = budgetPaise > 0 ? Math.min(Math.max(remainingPaise / budgetPaise, 0), 1) : 0;

    return {
      dateString,
      spentPaise,
      incomePaise: calculatedIncome,
      budgetPaise,
      remainingPaise,
      progress,
      budgetExceeded: spentPaise > budgetPaise,
      transactionsCount: dayTxns.length,
    };
  }

  /**
   * Recategorizes an existing transaction and optionally creates a permanent rule.
   */
  async recategorize(transactionId: string, newCategory: string, createRule = true): Promise<void> {
    const txn = await this.db.getTransactionById(transactionId);
    if (!txn) return;

    const updated: Transaction = {
      ...txn,
      category: newCategory,
      updatedAt: Date.now(),
    };

    await this.db.saveTransaction(updated);

    if (createRule && txn.merchant) {
      await this.db.addCategoryRule({
        merchantPattern: txn.merchant,
        category: newCategory,
        userCreated: true,
      });
    }

    this.notifyUpdate();
  }

  /**
   * Broadcasts update event across components / windows.
   */
  private notifyUpdate() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('sorts-me-update'));
    }
  }
}

export const ledger = new TransactionLedger();
