import type { RawNotification, Transaction, TransactionCandidate } from './types';
import { normalizeMerchant, resolveCategory } from './categorizer';

/**
 * Generates an idempotent hash for an incoming raw notification.
 */
export function computeNotificationHash(raw: RawNotification): string {
  const content = `${raw.packageName}|${raw.notificationKey}|${raw.title}|${raw.text}|${raw.postedTime}`;
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return `hash_${Math.abs(hash).toString(16)}`;
}

/**
 * Searches the existing transaction pool for a duplicate payment.
 */
export function findExistingDuplicate(
  candidate: TransactionCandidate,
  recentTransactions: Transaction[]
): Transaction | null {
  // 1. Primary Match: UPI Reference ID / Transaction ID within 24 hours
  if (candidate.referenceId) {
    const candidateRef = candidate.referenceId.trim().toLowerCase();
    const twentyFourHours = 24 * 60 * 60 * 1000;

    for (const txn of recentTransactions) {
      if (
        txn.referenceId &&
        txn.referenceId.trim().toLowerCase() === candidateRef &&
        Math.abs(candidate.timestamp - txn.transactionTimestamp) <= twentyFourHours
      ) {
        return txn;
      }
    }
  }

  // 2. Secondary Match: Fuzzy Time Window (15 minutes)
  // Exact amount (in paise) + exact direction + similar merchant
  const fifteenMinutes = 15 * 60 * 1000;
  const candidateMerchantNorm = normalizeMerchant(candidate.merchant).toLowerCase();

  for (const txn of recentTransactions) {
    // Amount and direction must match exactly
    if (txn.amount !== candidate.amount || txn.direction !== candidate.direction) {
      continue;
    }

    // Must be within 15-minute window
    const timeDelta = Math.abs(candidate.timestamp - txn.transactionTimestamp);
    if (timeDelta > fifteenMinutes) {
      continue;
    }

    const existingMerchantNorm = normalizeMerchant(txn.merchant).toLowerCase();

    // Check merchant similarity
    const exactMerchantMatch = candidateMerchantNorm === existingMerchantNorm;
    const isGenericMerchant =
      existingMerchantNorm.includes('bank') ||
      existingMerchantNorm.includes('unknown') ||
      existingMerchantNorm.includes('payment') ||
      candidateMerchantNorm.includes('bank') ||
      candidateMerchantNorm.includes('unknown') ||
      candidateMerchantNorm.includes('payment');

    const accountsMatch =
      candidate.accountHint &&
      txn.accountHint &&
      candidate.accountHint.toLowerCase() === txn.accountHint.toLowerCase();

    if (exactMerchantMatch || accountsMatch || isGenericMerchant) {
      return txn;
    }
  }

  return null;
}

/**
 * Merges richer information from a secondary notification into an existing transaction.
 */
export function mergeDuplicateTransaction(
  existing: Transaction,
  candidate: TransactionCandidate,
  source: string
): Transaction {
  const isExistingGeneric =
    existing.merchant.toLowerCase().includes('bank') ||
    existing.merchant.toLowerCase().includes('unknown') ||
    existing.merchant.toLowerCase().includes('payment');

  const candidateNorm = normalizeMerchant(candidate.merchant);
  const isCandidateSpecific = !candidateNorm.toLowerCase().includes('bank') && !candidateNorm.toLowerCase().includes('unknown');

  // Upgrade merchant name if the new candidate is more specific
  let finalMerchant = existing.merchant;
  let finalCategory = existing.category;

  if (isExistingGeneric && isCandidateSpecific) {
    finalMerchant = candidateNorm;
    finalCategory = resolveCategory(candidateNorm, candidate.type, candidate.notes);
  }

  return {
    ...existing,
    merchant: finalMerchant,
    category: finalCategory,
    referenceId: existing.referenceId || candidate.referenceId,
    accountHint: existing.accountHint || candidate.accountHint,
    paymentMethod: existing.paymentMethod || candidate.paymentMethod,
    confidence: 'high',
    source: existing.source.includes(source) ? existing.source : `${existing.source}, ${source}`,
    updatedAt: Date.now(),
  };
}

export const dedupEngine = {
  calculateContentHash: computeNotificationHash,
  findDuplicate: findExistingDuplicate,
  merge: mergeDuplicateTransaction,
  evaluate(
    candidate: TransactionCandidate,
    raw: RawNotification,
    recentTransactions: Transaction[]
  ): { isDuplicate: boolean; existingTransaction: Transaction | null; mergeCandidate?: TransactionCandidate } {
    const hash = computeNotificationHash(raw);
    const hashMatch = recentTransactions.find((tx) => tx.idempotencyKey === hash);
    if (hashMatch) {
      return { isDuplicate: true, existingTransaction: hashMatch };
    }

    const dup = findExistingDuplicate(candidate, recentTransactions);
    if (dup) {
      return { isDuplicate: true, existingTransaction: dup, mergeCandidate: candidate };
    }

    return { isDuplicate: false, existingTransaction: null };
  },
};

