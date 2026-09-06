import test from 'node:test';
import assert from 'node:assert/strict';

import { formatPaise, numberToPaise, paiseToNumber } from '../types.ts';
import { convertCurrency, convertMajorAmount, formatCurrencyAmount, getCurrencySymbol } from '../currency.ts';
import { parseNotification } from '../parsers/index.ts';
import { dedupEngine } from '../dedup.ts';
import { categorizer } from '../categorizer.ts';
import { generateCsv, generateExcelXml, type ExportItem, type ExportSummary } from '../../lib/export-utils.ts';
import type { RawNotification, Transaction } from '../types.ts';

test('Integer Paise Math & Formatting', () => {
  assert.equal(numberToPaise(48.20), 4820);
  assert.equal(numberToPaise(1200.00), 120000);
  assert.equal(numberToPaise(0.05), 5);
  assert.equal(paiseToNumber(4820), 48.2);
  assert.equal(paiseToNumber(120000), 1200);

  // Formatting
  assert.equal(formatPaise(4820, false, '₹'), '₹48.20');
  assert.equal(formatPaise(120000, false, '₹'), '₹1,200.00');
  assert.equal(formatPaise(-5000, false, '₹'), '−₹50.00');
  assert.equal(formatPaise(4820, true, '₹'), '••••');
  assert.equal(formatPaise(1500, false, '$'), '$15.00');
});

test('Google Pay Parser', () => {
  const gpayNotification: RawNotification = {
    id: 'test-gpay-1',
    packageName: 'com.google.android.apps.nbu.paisa.user',
    notificationKey: 'gpay-key-1',
    title: 'Google Pay',
    text: 'Paid ₹48.20 to Whole Foods Market. UPI Ref: 423456789012',
    postedTime: Date.now(),
    receivedTime: Date.now(),
    contentHash: 'hash-gpay-1',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const candidate = parseNotification(gpayNotification);
  assert.ok(candidate, 'Candidate should be parsed');
  assert.equal(candidate.amount, 4820);
  assert.equal(candidate.direction, 'debit');
  assert.equal(candidate.type, 'expense');
  assert.equal(candidate.merchant, 'Whole Foods Market');
  assert.equal(candidate.category, 'Groceries');
  assert.equal(candidate.referenceId, '423456789012');
});

test('PhonePe Parser', () => {
  const phonePeNotification: RawNotification = {
    id: 'test-phonepe-1',
    packageName: 'com.phonepe.app',
    notificationKey: 'phonepe-key-1',
    title: 'Payment Successful',
    text: 'Paid ₹250.00 to Starbucks India UPI Ref: 123456789012',
    postedTime: Date.now(),
    receivedTime: Date.now(),
    contentHash: 'hash-phonepe-1',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const candidate = parseNotification(phonePeNotification);
  assert.ok(candidate, 'PhonePe payment should be parsed');
  assert.equal(candidate.amount, 25000);
  assert.equal(candidate.direction, 'debit');
  assert.equal(candidate.type, 'expense');
  assert.equal(candidate.merchant, 'Starbucks India');
  assert.equal(candidate.category, 'Food');
  assert.equal(candidate.referenceId, '123456789012');
});

test('Paytm Parser', () => {
  const paytmNotification: RawNotification = {
    id: 'test-paytm-1',
    packageName: 'net.one97.paytm',
    notificationKey: 'paytm-key-1',
    title: 'Paytm Money Received',
    text: 'Received Rs. 1,500.00 from Ramesh Kumar UPI Ref 987654321098',
    postedTime: Date.now(),
    receivedTime: Date.now(),
    contentHash: 'hash-paytm-1',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const candidate = parseNotification(paytmNotification);
  assert.ok(candidate, 'Paytm credit should be parsed');
  assert.equal(candidate.amount, 150000);
  assert.equal(candidate.direction, 'credit');
  assert.equal(candidate.type, 'income');
  assert.equal(candidate.merchant, 'Ramesh Kumar');
  assert.equal(candidate.referenceId, '987654321098');
});

test('CRED Parser', () => {
  const credNotification: RawNotification = {
    id: 'test-cred-1',
    packageName: 'com.dreamplug.androidapp',
    notificationKey: 'cred-key-1',
    title: 'Bill Payment Successful',
    text: 'Paid Rs 5,420 towards HDFC Bank Credit Card bill. Reference ID: CRED87654321',
    postedTime: Date.now(),
    receivedTime: Date.now(),
    contentHash: 'hash-cred-1',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const candidate = parseNotification(credNotification);
  assert.ok(candidate, 'CRED bill payment should be parsed');
  assert.equal(candidate.amount, 542000);
  assert.equal(candidate.direction, 'debit');
  assert.equal(candidate.type, 'transfer'); // Bill repayment is a transfer
  assert.equal(candidate.category, 'Credit Card Bill');
});

test('Bank SMS Parser (HDFC / SBI / ICICI format)', () => {
  const bankSms: RawNotification = {
    id: 'test-sms-1',
    packageName: 'com.google.android.apps.messaging',
    notificationKey: 'sms-key-1',
    title: 'VM-HDFCBK',
    text: 'Dear Customer, INR 48.20 debited from A/C **1234 on 06-SEP-26 to VPA wholefoods@okaxis. UPI Ref: 423456789012. Avl Bal INR 25,000.00.',
    postedTime: Date.now(),
    receivedTime: Date.now(),
    contentHash: 'hash-sms-1',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const candidate = parseNotification(bankSms);
  assert.ok(candidate, 'Bank SMS should be parsed');
  assert.equal(candidate.amount, 4820);
  assert.equal(candidate.direction, 'debit');
  assert.equal(candidate.accountHint, 'A/C **1234');
  assert.equal(candidate.referenceId, '423456789012');
});

test('ATM Withdrawal Classification (Transfer)', () => {
  const atmSms: RawNotification = {
    id: 'test-atm-1',
    packageName: 'com.google.android.apps.messaging',
    notificationKey: 'sms-atm-1',
    title: 'SBI-INB',
    text: 'Dear Customer, Rs 2,000.00 withdrawn from ATM A/C **5678 on 06-SEP-26. Avl Bal Rs 10,000.00.',
    postedTime: Date.now(),
    receivedTime: Date.now(),
    contentHash: 'hash-atm-1',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const candidate = parseNotification(atmSms);
  assert.ok(candidate, 'ATM withdrawal should be parsed');
  assert.equal(candidate.amount, 200000);
  assert.equal(candidate.direction, 'debit');
  assert.equal(candidate.type, 'transfer'); // ATM cash withdrawal is transfer
});

test('Categorizer & Merchant Normalizer', () => {
  assert.equal(categorizer.normalizeMerchant('UBER *TRIP 1234'), 'Uber');
  assert.equal(categorizer.normalizeMerchant('SWIGGY-BANGALORE'), 'Swiggy');
  assert.equal(categorizer.normalizeMerchant('AMZN Mktp IN*123'), 'Amazon');
  assert.equal(categorizer.normalizeMerchant('dmart retail ltd'), 'DMart');

  assert.equal(categorizer.categorize('Swiggy Instamart'), 'Food');
  assert.equal(categorizer.categorize('Uber Ride'), 'Travel');
  assert.equal(categorizer.categorize('Netflix Subscription'), 'Entertainment');
  assert.equal(categorizer.categorize('Apollo Pharmacy'), 'Health');
  assert.equal(categorizer.categorize('salary credited from acme inc'), 'Income');
});

test('Deduplication Engine - Exact Hash Duplicate', () => {
  const raw1: RawNotification = {
    id: 'raw-1',
    packageName: 'com.google.android.apps.nbu.paisa.user',
    notificationKey: 'key-1',
    title: 'Google Pay',
    text: 'Paid ₹100 to Chai Point UPI Ref 112233445566',
    postedTime: 1725600000000,
    receivedTime: 1725600000000,
    contentHash: 'hash-100',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const cand1 = parseNotification(raw1)!;
  const existingTx: Transaction = {
    id: 'tx-1',
    idempotencyKey: dedupEngine.calculateContentHash(raw1),
    source: 'Google Pay',
    sourcePackage: raw1.packageName,
    direction: cand1.direction,
    type: cand1.type,
    amount: cand1.amount,
    currency: cand1.currency,
    merchant: cand1.merchant,
    category: cand1.category!,
    transactionTimestamp: cand1.timestamp,
    detectionTimestamp: cand1.timestamp,
    referenceId: cand1.referenceId,
    confidence: cand1.confidence,
    status: 'confirmed',
    createdAt: cand1.timestamp,
    updatedAt: cand1.timestamp,
  };

  const result = dedupEngine.evaluate(cand1, raw1, [existingTx]);
  assert.equal(result.isDuplicate, true);
  assert.equal(result.existingTransaction?.id, 'tx-1');
});

test('Deduplication Engine - GPay + Bank SMS Merge', () => {
  const timestamp = 1725600000000;
  const existingGpayTx: Transaction = {
    id: 'tx-gpay',
    idempotencyKey: 'gpay-hash',
    source: 'Google Pay',
    sourcePackage: 'com.google.android.apps.nbu.paisa.user',
    direction: 'debit',
    type: 'expense',
    amount: 4820,
    currency: 'INR',
    merchant: 'Whole Foods Market',
    category: 'Food',
    transactionTimestamp: timestamp,
    detectionTimestamp: timestamp,
    referenceId: '423456789012',
    confidence: 'high',
    status: 'confirmed',
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  // Bank SMS arrives 10 seconds later for the same payment
  const bankSmsRaw: RawNotification = {
    id: 'raw-bank-sms',
    packageName: 'com.google.android.apps.messaging',
    notificationKey: 'bank-sms-key',
    title: 'HDFCBK',
    text: 'INR 48.20 debited from A/C **1234. UPI Ref: 423456789012',
    postedTime: timestamp + 10000,
    receivedTime: timestamp + 10000,
    contentHash: 'bank-sms-hash',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const bankCandidate = parseNotification(bankSmsRaw)!;
  const dedupResult = dedupEngine.evaluate(bankCandidate, bankSmsRaw, [existingGpayTx]);

  assert.equal(dedupResult.isDuplicate, true, 'Must identify as duplicate via UPI Reference');
  assert.equal(dedupResult.existingTransaction?.id, 'tx-gpay');
  assert.equal(dedupResult.mergeCandidate?.accountHint, 'A/C **1234');
});

test('Export Utilities - CSV & Excel XML Generation', () => {
  const sampleItems: ExportItem[] = [
    {
      id: 'item-1',
      date: '2026-09-06',
      time: '4:36 PM',
      title: 'Whole Foods Market',
      category: 'Food',
      kind: 'spent',
      amount: 48.20,
      tags: ['expense', 'A/C **1234'],
    },
    {
      id: 'item-2',
      date: '2026-09-06',
      time: '2:15 PM',
      title: 'Freelance transfer',
      category: 'Income',
      kind: 'earned',
      amount: 320.00,
      tags: ['income'],
    },
  ];

  const summary: ExportSummary = {
    spent: 48.20,
    earned: 320.00,
    net: 271.80,
    filterLabel: 'All Transactions',
  };

  const csv = generateCsv(sampleItems, summary, '₹');
  assert.ok(csv.startsWith('\uFEFF"SORTS-ME SPENDING & INCOME REPORT"'));
  assert.ok(csv.includes('"Total Expenses","-₹48.20"'));
  assert.ok(csv.includes('"Total Income","+₹320.00"'));
  assert.ok(csv.includes('Whole Foods Market'));

  const xml = generateExcelXml(sampleItems, summary, '₹');
  assert.ok(xml.includes('<?xml version="1.0"?>'));
  assert.ok(xml.includes('<Workbook'));
  assert.ok(xml.includes('Whole Foods Market'));
  assert.ok(xml.includes('Freelance transfer'));
});

test('Global Currencies & Payment Method Extraction (UPI, Card, NetBanking)', () => {
  // 1. Card purchase in USD
  const chaseCardNotification: RawNotification = {
    id: 'test-chase-1',
    packageName: 'com.chase.sig.android',
    notificationKey: 'chase-key-1',
    title: 'Chase Alert',
    text: 'You made a $56.45 transaction at WHOLE FOODS with card ending in 4321.',
    postedTime: Date.now(),
    receivedTime: Date.now(),
    contentHash: 'hash-chase-1',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const candidateUSD = parseNotification(chaseCardNotification);
  assert.ok(candidateUSD, 'USD Card transaction should be parsed');
  assert.equal(candidateUSD.amount, 5645);
  assert.equal(candidateUSD.currency, 'USD');
  assert.equal(candidateUSD.paymentMethod, 'card');
  assert.equal(candidateUSD.accountHint, 'Card **4321');
  assert.equal(candidateUSD.direction, 'debit');

  // 2. Card purchase in EUR
  const euroCardNotification: RawNotification = {
    id: 'test-revolut-1',
    packageName: 'com.revolut.revolut',
    notificationKey: 'revolut-key-1',
    title: 'Revolut',
    text: 'Paid €18.20 at Paul Bakery using debit card xx9876',
    postedTime: Date.now(),
    receivedTime: Date.now(),
    contentHash: 'hash-revolut-1',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const candidateEUR = parseNotification(euroCardNotification);
  assert.ok(candidateEUR, 'EUR Card transaction should be parsed');
  assert.equal(candidateEUR.amount, 1820);
  assert.equal(candidateEUR.currency, 'EUR');
  assert.equal(candidateEUR.paymentMethod, 'card');
  assert.equal(candidateEUR.accountHint, 'Card **9876');

  // 3. Indian UPI payment
  const upiNotification: RawNotification = {
    id: 'test-upi-sms',
    packageName: 'com.google.android.apps.messaging',
    notificationKey: 'sms-key-upi',
    title: 'HDFC Bank',
    text: 'Debited ₹420.00 from A/C **5678 to VPA swiggy@okhdfcbank UPI Ref: 425368192837.',
    postedTime: Date.now(),
    receivedTime: Date.now(),
    contentHash: 'hash-upi-sms',
    processingStatus: 'pending',
    parserVersion: 1,
  };

  const candidateUPI = parseNotification(upiNotification);
  assert.ok(candidateUPI, 'UPI notification should be parsed');
  assert.equal(candidateUPI.amount, 42000);
  assert.equal(candidateUPI.currency, 'INR');
  assert.equal(candidateUPI.paymentMethod, 'upi');
  assert.equal(candidateUPI.referenceId, '425368192837');
});

test('Currency Conversion Engine & Integrity', () => {
  // 1. Same currency returns exact amount
  assert.equal(convertCurrency(5000, 'INR', 'INR'), 5000);
  assert.equal(convertCurrency(1000, 'USD', 'USD'), 1000);

  // 2. INR to USD: 86500 paise (₹865.00) -> 1000 cents ($10.00) at 86.5 rate
  assert.equal(convertCurrency(86500, 'INR', 'USD'), 1000);

  // 3. USD to INR: 1000 cents ($10.00) -> 86500 paise (₹865.00)
  assert.equal(convertCurrency(1000, 'USD', 'INR'), 86500);

  // 4. EUR to USD: 1000 cents (€10.00) -> (10 / 0.92) * 1.0 * 100 = 1087 cents ($10.87)
  assert.equal(convertCurrency(1000, 'EUR', 'USD'), 1087);

  // 5. USD to GBP: 10000 cents ($100.00) -> 100 * 0.79 * 100 = 7900 pence (£79.00)
  assert.equal(convertCurrency(10000, 'USD', 'GBP'), 7900);

  // 6. Major amount conversion
  assert.equal(convertMajorAmount(865, 'INR', 'USD'), 10);
  assert.equal(convertMajorAmount(10, 'USD', 'INR'), 865);

  // 7. Symbols
  assert.equal(getCurrencySymbol('USD'), '$');
  assert.equal(getCurrencySymbol('EUR'), '€');
  assert.equal(getCurrencySymbol('GBP'), '£');
  assert.equal(getCurrencySymbol('INR'), '₹');

  // 8. Formatting
  assert.equal(formatCurrencyAmount(125050, 'USD'), '$1,250.50');
  assert.equal(formatCurrencyAmount(12500050, 'INR'), '₹1,25,000.50');
  assert.equal(formatCurrencyAmount(5000, 'EUR'), '€50.00');
  assert.equal(formatCurrencyAmount(7500, 'GBP'), '£75.00');
  assert.equal(formatCurrencyAmount(5000, 'USD', true), '••••');
});

test('Ledger Multi-Currency Balance Isolation', async () => {
  const { TransactionLedger } = await import('../ledger.ts');

  // In-memory db mock for Node test environment
  let currentSettings: any = {
    name: 'John',
    currency: 'INR',
    startingBalance: 5000000,
    dailyBudget: 80000,
  };
  const mockTransactions: any[] = [];

  const mockDb: any = {
    getSettings: async () => ({ ...currentSettings }),
    updateSettings: async (updates: any) => {
      currentSettings = { ...currentSettings, ...updates };
      return { ...currentSettings };
    },
    getAllTransactions: async () => [...mockTransactions],
    saveTransaction: async (tx: any) => {
      mockTransactions.push(tx);
    },
  };

  const testLedger = new TransactionLedger(mockDb);

  // Setup initial settings: INR, starting balance ₹50,000 (5,000,000 paise)
  // Record an INR transaction: ₹500 expense
  mockTransactions.push({
    id: 'txn-inr-1',
    idempotencyKey: 'idemp-1',
    source: 'GPay',
    direction: 'debit',
    type: 'expense',
    amount: 50000,
    currency: 'INR',
    merchant: 'Chai Point',
    category: 'Food',
    transactionTimestamp: Date.now(),
    detectionTimestamp: Date.now(),
    paymentMethod: 'upi',
    status: 'confirmed',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  const inrSummary = await testLedger.getBalanceSummary();
  // Balance: 50,000 - 500 = 49,500
  assert.equal(inrSummary.currentBalancePaise, 4950000);
  assert.equal(inrSummary.totalExpensePaise, 50000);

  // Now simulate country change to USD:
  // User sets starting balance in USD to $1,000 (100,000 cents)
  currentSettings = {
    ...currentSettings,
    currency: 'USD',
    startingBalance: 100000,
    dailyBudget: 2500,
  };

  // The ledger MUST isolate currencies: the past INR transaction should NOT be subtracted from the USD balance!
  const usdSummary = await testLedger.getBalanceSummary();
  assert.equal(usdSummary.currentBalancePaise, 100000, 'Past INR transactions must not deduct from USD balance');
  assert.equal(usdSummary.totalExpensePaise, 0, 'USD expenses must be 0 before any USD transaction');

  // Add a USD transaction: $15 expense
  mockTransactions.push({
    id: 'txn-usd-1',
    idempotencyKey: 'idemp-2',
    source: 'Chase',
    direction: 'debit',
    type: 'expense',
    amount: 1500,
    currency: 'USD',
    merchant: 'Target',
    category: 'Shopping',
    transactionTimestamp: Date.now(),
    detectionTimestamp: Date.now(),
    paymentMethod: 'card',
    status: 'confirmed',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  const usdSummaryAfterSpend = await testLedger.getBalanceSummary();
  // Balance: 100,000 - 1,500 = 98,500 cents ($985.00)
  assert.equal(usdSummaryAfterSpend.currentBalancePaise, 98500);
  assert.equal(usdSummaryAfterSpend.totalExpensePaise, 1500);
});

