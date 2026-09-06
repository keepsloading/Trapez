import type { CategoryRule, TransactionCandidate, TransactionType } from './types';

// --------------------------------------------------------------------------
// 1. Merchant Normalization Dictionary
// --------------------------------------------------------------------------
const CANONICAL_MERCHANTS: Record<string, string> = {
  swiggy: 'Swiggy',
  'swiggy instamart': 'Swiggy Instamart',
  'bundl technologies': 'Swiggy',
  zomato: 'Zomato',
  'zomato media': 'Zomato',
  blinkit: 'Blinkit',
  grofers: 'Blinkit',
  zepto: 'Zepto',
  uber: 'Uber',
  'uber india': 'Uber',
  ola: 'Ola',
  'ani technologies': 'Ola',
  rapido: 'Rapido',
  amazon: 'Amazon',
  amzn: 'Amazon',
  'amazon seller services': 'Amazon',
  'amazon pay': 'Amazon',
  flipkart: 'Flipkart',
  myntra: 'Myntra',
  netflix: 'Netflix',
  spotify: 'Spotify',
  starbucks: 'Starbucks',
  'tata starbucks': 'Starbucks',
  'chai point': 'Chai Point',
  'blue tokai': 'Blue Tokai',
  'ritual coffee': 'Ritual Coffee',
  'whole foods market': 'Whole Foods Market',
  'metro transit': 'Metro Transit',
  'city lights books': 'City Lights Books',
  dmart: 'DMart',
  'avenue supermarts': 'DMart',
  airtel: 'Airtel',
  jio: 'Jio',
  'cred bill': 'Credit Card Bill',
  'atm cash withdrawal': 'ATM Cash Withdrawal',
  'freelance transfer': 'Freelance Transfer',
  'studio retainer': 'Studio Retainer',
  mijote: 'Mijote',
  'local farmers market': 'Local Farmers Market',
};

// --------------------------------------------------------------------------
// 2. Default Category Mappings by Merchant
// --------------------------------------------------------------------------
const MERCHANT_CATEGORIES: Record<string, string> = {
  // Food & Dining
  Swiggy: 'Food',
  Zomato: 'Food',
  Starbucks: 'Food',
  'Chai Point': 'Food',
  'Blue Tokai': 'Food',
  'Ritual Coffee': 'Food',
  McDonalds: 'Food',
  Dominos: 'Food',
  Mijote: 'Food',

  // Travel & Commute
  Uber: 'Travel',
  Ola: 'Travel',
  Rapido: 'Travel',
  'Metro Transit': 'Travel',
  IRCTC: 'Travel',
  MakeMyTrip: 'Travel',
  Lyft: 'Travel',

  // Groceries
  'Swiggy Instamart': 'Groceries',
  Blinkit: 'Groceries',
  Zepto: 'Groceries',
  DMart: 'Groceries',
  'Whole Foods Market': 'Groceries',
  'Local Farmers Market': 'Groceries',

  // Shopping & Personal
  Amazon: 'Shopping',
  Flipkart: 'Shopping',
  Myntra: 'Shopping',
  'City Lights Books': 'Personal',

  // Entertainment
  Netflix: 'Entertainment',
  Spotify: 'Entertainment',
  BookMyShow: 'Entertainment',
  Hotstar: 'Entertainment',
  YouTube: 'Entertainment',

  // Bills & Utilities
  Airtel: 'Bills',
  Jio: 'Bills',

  // Transfers & Banking
  'Credit Card Bill Payment': 'Transfer',
  'ATM Cash Withdrawal': 'Transfer',
  'Account Transfer': 'Transfer',

  // Income
  'Freelance Transfer': 'Income',
  'Studio Retainer': 'Income',
  Salary: 'Income',
};

// --------------------------------------------------------------------------
// 3. Keyword Rules
// --------------------------------------------------------------------------
const KEYWORD_RULES: Array<{ pattern: RegExp; category: string; type?: TransactionType }> = [
  { pattern: /salary|freelance|retainer|dividend|interest|cashback|refund/i, category: 'Income', type: 'income' },
  { pattern: /atm|cash withdraw|to self|credit card bill/i, category: 'Transfer', type: 'transfer' },
  { pattern: /food|restaurant|cafe|coffee|tea|chai|bakery|kitchen|bistro|diner|burger|pizza|swiggy|zomato/i, category: 'Food' },
  { pattern: /travel|cab|taxi|uber|ola|rapido|metro|transit|railway|train|flight|air|petrol|fuel|toll/i, category: 'Travel' },
  { pattern: /grocery|groceries|mart|supermarket|vegetable|fruit|produce|market|bazaar|milk|dairy/i, category: 'Groceries' },
  { pattern: /shopping|clothing|fashion|apparel|books|electronics|store|mall|retail|amazon|flipkart/i, category: 'Shopping' },
  { pattern: /entertainment|movie|cinema|film|theatre|music|ott|netflix|spotify|game|gaming/i, category: 'Entertainment' },
  { pattern: /bill|electricity|utility|water|gas|wifi|broadband|recharge|dth|mobile|postpaid|prepaid/i, category: 'Bills' },
  { pattern: /health|pharmacy|chemist|hospital|clinic|doctor|dental|medicine/i, category: 'Health' },
];

/**
 * Normalizes raw merchant strings into clean, canonical merchant names.
 */
export function normalizeMerchant(rawMerchant: string): string {
  if (!rawMerchant) return 'Unknown Payee';

  // 1. Remove UPI handles e.g. "john@okhdfcbank" -> "john"
  let cleaned = rawMerchant.replace(/@[a-zA-Z0-9._-]+$/, '');

  // 2. Remove common legal suffixes and noise words
  cleaned = cleaned.replace(/\b(pvt\.?|ltd\.?|private limited|llp|inc\.?|technologies|services|payments?|india)\b/gi, '');

  // 3. Remove punctuation & multiple spaces
  cleaned = cleaned.replace(/[-_.*#/]/g, ' ').replace(/\s+/g, ' ').trim();

  // 4. Check canonical dictionary
  const lower = cleaned.toLowerCase();
  for (const [key, canonical] of Object.entries(CANONICAL_MERCHANTS)) {
    if (
      lower === key ||
      lower.startsWith(`${key} `) ||
      lower.endsWith(` ${key}`) ||
      lower.includes(` ${key} `)
    ) {
      return canonical;
    }
  }

  // 5. Title Case fallback
  if (cleaned.length > 0) {
    return cleaned
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  }

  return 'Unknown Payee';
}

/**
 * Determines transaction category with 4-tier resolution:
 * 1. User overrides
 * 2. Merchant dictionary
 * 3. Keyword heuristic rules
 * 4. General fallback
 */
export function resolveCategory(
  merchant: string,
  type: TransactionType,
  notes?: string,
  userRules: CategoryRule[] = []
): string {
  const norm = normalizeMerchant(merchant);
  const lowerNorm = norm.toLowerCase();

  // 1. User-created rules override everything
  const userMatch = userRules.find((rule) => {
    try {
      const re = new RegExp(rule.merchantPattern, 'i');
      return re.test(norm) || re.test(merchant);
    } catch {
      return norm.toLowerCase() === rule.merchantPattern.toLowerCase();
    }
  });

  if (userMatch) {
    return userMatch.category;
  }

  // 2. Direct dictionary match
  if (MERCHANT_CATEGORIES[norm]) {
    return MERCHANT_CATEGORIES[norm];
  }

  // 3. Check for Income / Transfer types
  if (type === 'income') return 'Income';
  if (type === 'transfer') return 'Transfer';

  // 4. Keyword heuristic matching
  const searchCorpus = `${merchant} ${notes || ''}`.toLowerCase();
  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(searchCorpus) || rule.pattern.test(lowerNorm)) {
      return rule.category;
    }
  }

  return 'General';
}

/**
 * Detects whether a transaction is likely a recurring subscription or regular bill.
 */
export function isRecurringTransaction(candidate: TransactionCandidate): boolean {
  const recurringMerchants = ['Netflix', 'Spotify', 'YouTube', 'Prime Video', 'Hotstar', 'Airtel', 'Jio', 'Gym', 'Rent', 'SIP'];
  const normalized = normalizeMerchant(candidate.merchant);

  if (recurringMerchants.includes(normalized)) {
    return true;
  }

  const text = `${candidate.merchant} ${candidate.notes || ''}`.toLowerCase();
  return /autopay|standing instruction|subscription|recurring|monthly auto debit/i.test(text);
}

export const categorizer = {
  normalizeMerchant,
  categorize: (
    merchant: string,
    type: TransactionType = 'expense',
    notes?: string,
    userRules: CategoryRule[] = []
  ) => resolveCategory(merchant, type, notes, userRules),
  isRecurringTransaction,
};


