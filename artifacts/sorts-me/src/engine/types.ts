/**
 * SORTS ME - Core Domain Types
 * Strict integer minor currency units (paise for INR, cents for USD).
 * 1 INR = 100 paise. (e.g. ₹48.20 -> 4820 paise).
 */

export type Currency = 'INR' | 'USD' | 'EUR' | 'GBP';

export type TransactionDirection = 'debit' | 'credit';

export type TransactionType = 'expense' | 'income' | 'transfer' | 'adjustment';

export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'needs_review';

export type TransactionStatus = 'confirmed' | 'needs_review' | 'ignored';

export interface RawNotification {
  id: string;
  packageName: string;
  notificationKey: string;
  title: string;
  text: string;
  subtext?: string;
  postedTime: number; // Unix epoch ms
  receivedTime: number; // Unix epoch ms
  contentHash: string;
  processingStatus: 'pending' | 'processed' | 'ignored' | 'failed';
  parserVersion: number;
}

export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'atm' | 'wallet' | 'cash' | 'other';

export interface TransactionCandidate {
  amount: number; // Integer minor units (paise / cents)
  currency: Currency;
  direction: TransactionDirection;
  type: TransactionType;
  merchant: string;
  category?: string;
  referenceId?: string;
  accountHint?: string;
  paymentMethod?: PaymentMethod;
  timestamp: number; // Unix epoch ms
  confidence: ConfidenceLevel;
  notes?: string;
  isRecurring?: boolean;
}

export interface Transaction {
  id: string;
  idempotencyKey: string;
  source: string; // e.g. "Google Pay", "PhonePe", "HDFC Bank", "Chase"
  sourcePackage: string;
  direction: TransactionDirection;
  type: TransactionType;
  amount: number; // Integer minor units (paise / cents)
  currency: Currency;
  merchant: string;
  category: string;
  transactionTimestamp: number; // Unix epoch ms
  detectionTimestamp: number; // Unix epoch ms
  referenceId?: string;
  accountHint?: string;
  paymentMethod?: PaymentMethod;
  confidence: ConfidenceLevel;
  status: TransactionStatus;
  rawNotificationId?: string;
  createdAt: number;
  updatedAt: number;
  isRecurring?: boolean;
  notes?: string;
}

export interface UserSettings {
  name: string;
  startingBalance: number; // in paise
  dailyBudget: number; // in paise
  spentTodayOverride?: number; // in paise, optional manual adjustment
  onboardingCompleted: boolean;
  onboardingStep: 1 | 2 | 3 | 4; // 1: Name, 2: Balance, 3: Permission, 4: Done
  currency: Currency;
  countryCode?: string;
  lastKnownCountry?: string;
  notificationPermissionGranted: boolean;
  dndPermissionGranted?: boolean;
}

export interface CategoryRule {
  merchantPattern: string; // Regex or exact lowercase match
  category: string;
  userCreated: boolean;
  updatedAt: number;
}

export interface TodaySummary {
  dateString: string; // "YYYY-MM-DD"
  spentPaise: number;
  incomePaise: number;
  budgetPaise: number;
  remainingPaise: number;
  progress: number; // 0.0 to 1.0
  budgetExceeded: boolean;
  transactionsCount: number;
}

export interface BalanceSummary {
  startingBalancePaise: number;
  totalIncomePaise: number;
  totalExpensePaise: number;
  totalTransfersPaise: number;
  currentBalancePaise: number;
}

export interface FilterOptions {
  query?: string;
  categories?: string[];
  types?: TransactionType[];
  startDate?: string; // "YYYY-MM-DD"
  endDate?: string; // "YYYY-MM-DD"
  tags?: string[];
  status?: TransactionStatus;
  limit?: number;
  offset?: number;
}

/**
 * Currency Formatting Helpers
 * Strictly converts integer minor units (paise) to display strings.
 */
export function formatPaise(paise: number, hidden = false, currencySymbol = '₹'): string {
  if (hidden) return '••••';
  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const major = Math.floor(absPaise / 100);
  const minor = absPaise % 100;
  const minorStr = minor.toString().padStart(2, '0');
  const sign = isNegative ? '−' : '';
  const locale = currencySymbol === '₹' ? 'en-IN' : 'en-US';
  return `${sign}${currencySymbol}${major.toLocaleString(locale)}.${minorStr}`;
}

export function paiseToNumber(paise: number): number {
  return paise / 100;
}

export function numberToPaise(amount: number): number {
  return Math.round(amount * 100);
}
