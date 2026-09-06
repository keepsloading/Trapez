import type { RawNotification, TransactionCandidate, TransactionType, Currency } from '../types';
import { resolveCategory } from '../categorizer';
import {
  type NotificationParser,
  parseAmountToPaise,
  extractReferenceId,
  extractAccountHint,
  extractCurrency,
  extractPaymentMethod,
} from './parser-interface';

/**
 * Filter out promotional/spam notification patterns.
 * If true, these notifications are completely ignored and do NOT create candidates.
 */
export function isPromotionalOrSpam(text: string): boolean {
  const lower = text.toLowerCase();
  const spamKeywords = [
    'cashback offer',
    'win up to',
    'scratch card',
    'get flat',
    'discount on',
    'recharge now',
    'spin to win',
    'exclusive offer',
    'pre-approved',
    'apply for credit card',
    'loan approved',
    'hurry! offer ends',
    'reminder: your payment is due',
    'bill is generated',
    'complete your kyc',
    'tap to pay',
  ];

  return spamKeywords.some((keyword) => lower.includes(keyword));
}

// --------------------------------------------------------------------------
// 1. Google Pay Parser
// --------------------------------------------------------------------------
export class GooglePayParser implements NotificationParser {
  readonly id = 'google-pay';
  readonly name = 'Google Pay';
  readonly supportedPackages = ['com.google.android.apps.nbu.paisa.user'];

  canParse(raw: RawNotification): boolean {
    return this.supportedPackages.includes(raw.packageName);
  }

  parse(raw: RawNotification): TransactionCandidate | null {
    const combined = `${raw.title} ${raw.text} ${raw.subtext || ''}`.trim();
    if (isPromotionalOrSpam(combined)) return null;

    const amount = parseAmountToPaise(combined);
    if (!amount) return null;

    const isCredit = /received|credited|refund/i.test(combined);
    const direction = isCredit ? 'credit' : 'debit';
    const type: TransactionType = isCredit ? 'income' : 'expense';

    // Merchant extraction
    // e.g. "Paid ₹320.00 to Starbucks" or "You paid ₹50.00 to Chai Point"
    let merchant = 'Unknown Merchant';
    const paidMatch = combined.match(/(?:paid|sent)\s*(?:₹|rs\.?|inr)?\s*[\d,.]*\s*(?:to|at)\s+([^.\n\r]+)/i);
    if (paidMatch && paidMatch[1]) {
      merchant = paidMatch[1].trim();
    } else if (isCredit) {
      const recMatch = combined.match(/(?:received|from)\s*(?:₹|rs\.?|inr)?\s*[\d,.]*\s*(?:from)\s+([^.\n\r]+)/i);
      if (recMatch && recMatch[1]) merchant = recMatch[1].trim();
    }

    // Clean up trailing details from merchant string
    merchant = merchant.split(/(?:using|with|via|upi ref|ref no|\.|\bon\b)/i)[0].trim();

    return {
      amount,
      currency: extractCurrency(combined, 'INR'),
      direction,
      type,
      merchant: merchant || 'Google Pay Transfer',
      category: resolveCategory(merchant || 'Google Pay Transfer', type, raw.text),
      referenceId: extractReferenceId(combined),
      accountHint: extractAccountHint(combined),
      paymentMethod: 'upi',
      timestamp: raw.postedTime || raw.receivedTime,
      confidence: 'high',
      notes: raw.text,
    };
  }
}

// --------------------------------------------------------------------------
// 2. PhonePe Parser
// --------------------------------------------------------------------------
export class PhonePeParser implements NotificationParser {
  readonly id = 'phonepe';
  readonly name = 'PhonePe';
  readonly supportedPackages = ['com.phonepe.app'];

  canParse(raw: RawNotification): boolean {
    return this.supportedPackages.includes(raw.packageName);
  }

  parse(raw: RawNotification): TransactionCandidate | null {
    const combined = `${raw.title} ${raw.text} ${raw.subtext || ''}`.trim();
    if (isPromotionalOrSpam(combined)) return null;

    const amount = parseAmountToPaise(combined);
    if (!amount) return null;

    const isCredit = /received|credited|cashback/i.test(combined);
    const direction = isCredit ? 'credit' : 'debit';
    const type: TransactionType = isCredit ? 'income' : 'expense';

    let merchant = 'PhonePe Merchant';
    const match = combined.match(/(?:payment of\s*)?(?:₹|rs\.?|inr)?\s*[\d,.]*\s*(?:to|at)\s+([^.\n\r]+)/i);
    if (match && match[1]) {
      merchant = match[1].trim();
    } else if (isCredit) {
      const recMatch = combined.match(/(?:from)\s+([^.\n\r]+)/i);
      if (recMatch && recMatch[1]) merchant = recMatch[1].trim();
    }

    merchant = merchant.split(/(?:successful|using|with|via|upi ref|ref no|txn id|transaction id|\.|\bon\b)/i)[0].trim();

    return {
      amount,
      currency: extractCurrency(combined, 'INR'),
      direction,
      type,
      merchant: merchant || 'PhonePe',
      category: resolveCategory(merchant || 'PhonePe', type, raw.text),
      referenceId: extractReferenceId(combined),
      accountHint: extractAccountHint(combined),
      paymentMethod: 'upi',
      timestamp: raw.postedTime || raw.receivedTime,
      confidence: 'high',
      notes: raw.text,
    };
  }
}

// --------------------------------------------------------------------------
// 3. Paytm Parser
// --------------------------------------------------------------------------
export class PaytmParser implements NotificationParser {
  readonly id = 'paytm';
  readonly name = 'Paytm';
  readonly supportedPackages = ['net.one97.paytm'];

  canParse(raw: RawNotification): boolean {
    return this.supportedPackages.includes(raw.packageName);
  }

  parse(raw: RawNotification): TransactionCandidate | null {
    const combined = `${raw.title} ${raw.text} ${raw.subtext || ''}`.trim();
    if (isPromotionalOrSpam(combined)) return null;

    const amount = parseAmountToPaise(combined);
    if (!amount) return null;

    const isCredit = /received|credited|added/i.test(combined);
    const direction = isCredit ? 'credit' : 'debit';
    const type: TransactionType = isCredit ? 'income' : 'expense';

    let merchant = 'Paytm Merchant';
    const match = combined.match(/(?:paid|sent)\s*(?:₹|rs\.?|inr)?\s*[\d,.]*\s*(?:to|at|for)\s+([^.\n\r]+)/i);
    if (match && match[1]) {
      merchant = match[1].trim();
    } else if (isCredit) {
      const rec = combined.match(/(?:from)\s+([^.\n\r]+)/i);
      if (rec && rec[1]) merchant = rec[1].trim();
    }

    merchant = merchant.split(/(?:successful|wallet|using|with|via|upi ref|ref no|txn id|transaction id|\.|\bon\b)/i)[0].trim();

    return {
      amount,
      currency: extractCurrency(combined, 'INR'),
      direction,
      type,
      merchant: merchant || 'Paytm',
      category: resolveCategory(merchant || 'Paytm', type, raw.text),
      referenceId: extractReferenceId(combined),
      accountHint: extractAccountHint(combined),
      paymentMethod: extractPaymentMethod(combined, raw.packageName),
      timestamp: raw.postedTime || raw.receivedTime,
      confidence: 'high',
      notes: raw.text,
    };
  }
}

// --------------------------------------------------------------------------
// 4. CRED Parser
// --------------------------------------------------------------------------
export class CredParser implements NotificationParser {
  readonly id = 'cred';
  readonly name = 'CRED';
  readonly supportedPackages = ['com.dreamplug.androidapp'];

  canParse(raw: RawNotification): boolean {
    return this.supportedPackages.includes(raw.packageName);
  }

  parse(raw: RawNotification): TransactionCandidate | null {
    const combined = `${raw.title} ${raw.text} ${raw.subtext || ''}`.trim();
    if (isPromotionalOrSpam(combined)) return null;

    const amount = parseAmountToPaise(combined);
    if (!amount) return null;

    // Check if it is a credit card bill payment -> Transfer!
    const isBillPayment = /bill payment|towards your .* card|card bill/i.test(combined);
    if (isBillPayment) {
      return {
        amount,
        currency: extractCurrency(combined, 'INR'),
        direction: 'debit',
        type: 'transfer',
        merchant: 'Credit Card Bill Payment',
        category: 'Credit Card Bill',
        referenceId: extractReferenceId(combined),
        accountHint: extractAccountHint(combined),
        paymentMethod: 'card',
        timestamp: raw.postedTime || raw.receivedTime,
        confidence: 'high',
        notes: raw.text,
      };
    }

    const isCredit = /refund|cashback|credited/i.test(combined);
    const direction = isCredit ? 'credit' : 'debit';
    const type: TransactionType = isCredit ? 'income' : 'expense';

    let merchant = 'CRED';
    const match = combined.match(/(?:at|to)\s+([^.\n\r]+)/i);
    if (match && match[1]) {
      merchant = match[1].trim();
    }

    return {
      amount,
      currency: extractCurrency(combined, 'INR'),
      direction,
      type,
      merchant: merchant || 'CRED Purchase',
      category: resolveCategory(merchant || 'CRED Purchase', type, raw.text),
      referenceId: extractReferenceId(combined),
      accountHint: extractAccountHint(combined),
      paymentMethod: extractPaymentMethod(combined, raw.packageName),
      timestamp: raw.postedTime || raw.receivedTime,
      confidence: 'high',
      notes: raw.text,
    };
  }
}

// --------------------------------------------------------------------------
// 5. Bank SMS & Banking App Parser
// --------------------------------------------------------------------------
export class BankSmsParser implements NotificationParser {
  readonly id = 'bank-sms';
  readonly name = 'Bank Notifications & SMS';

  canParse(raw: RawNotification): boolean {
    const pkg = raw.packageName.toLowerCase();
    // Match SMS apps or known Indian & Global banking apps
    const isSms =
      pkg.includes('messaging') ||
      pkg.includes('mms') ||
      pkg.includes('sms') ||
      pkg.includes('samsung.android.messaging');

    const isBank =
      pkg.includes('hdfc') ||
      pkg.includes('sbi') ||
      pkg.includes('icici') ||
      pkg.includes('axis') ||
      pkg.includes('kotak') ||
      pkg.includes('chase') ||
      pkg.includes('bankofamerica') ||
      pkg.includes('wellsfargo') ||
      pkg.includes('citi') ||
      pkg.includes('capitalone') ||
      pkg.includes('barclays') ||
      pkg.includes('monzo') ||
      pkg.includes('revolut') ||
      pkg.includes('paypal') ||
      pkg.includes('venmo') ||
      pkg.includes('apple') ||
      pkg.includes('wallet');

    return isSms || isBank;
  }

  parse(raw: RawNotification, fallbackCurrency: Currency = 'INR'): TransactionCandidate | null {
    const combined = `${raw.title} ${raw.text} ${raw.subtext || ''}`.trim();
    if (isPromotionalOrSpam(combined)) return null;

    const amount = parseAmountToPaise(combined);
    if (!amount) return null;

    const currency = extractCurrency(combined, fallbackCurrency);

    // Check for ATM cash withdrawal -> Transfer!
    const isAtm = /withdrawn from atm|atm wdl|atm cash|cash withdraw/i.test(combined);
    if (isAtm) {
      return {
        amount,
        currency,
        direction: 'debit',
        type: 'transfer',
        merchant: 'ATM Cash Withdrawal',
        category: 'ATM Cash Withdrawal',
        referenceId: extractReferenceId(combined),
        accountHint: extractAccountHint(combined),
        paymentMethod: 'atm',
        timestamp: raw.postedTime || raw.receivedTime,
        confidence: 'high',
        notes: raw.text,
      };
    }

    // Check for self transfer or credit card repayment
    if (/credit card bill|transfer to (?:self|own)|payment received towards card/i.test(combined)) {
      return {
        amount,
        currency,
        direction: 'debit',
        type: 'transfer',
        merchant: 'Account Transfer',
        category: 'Credit Card Bill',
        referenceId: extractReferenceId(combined),
        accountHint: extractAccountHint(combined),
        paymentMethod: 'card',
        timestamp: raw.postedTime || raw.receivedTime,
        confidence: 'high',
        notes: raw.text,
      };
    }

    const isCredit = /credited|refund|deposited|received/i.test(combined);
    const direction = isCredit ? 'credit' : 'debit';
    const type: TransactionType = isCredit ? 'income' : 'expense';

    // Extract Merchant from VPA info: e.g. "Info: UPI/425368192837/Swiggy" or "to VPA swiggy@hdfcbank"
    let merchant = 'Bank Transaction';
    const vpaMatch = combined.match(/(?:to\s+(?:vpa\s+)?|info:?\s*upi\/[0-9]+\/|at\s+)([A-Za-z0-9._\s-]+?)(?:@|\s+on|\.|\bref\b)/i);
    if (vpaMatch && vpaMatch[1]) {
      merchant = vpaMatch[1].replace(/_/g, ' ').trim();
    } else {
      const toMatch = combined.match(/(?:to|at|for)\s+([A-Za-z0-9\s.&'-]{3,25})/i);
      if (toMatch && toMatch[1]) {
        merchant = toMatch[1].trim();
      }
    }

    return {
      amount,
      currency,
      direction,
      type,
      merchant: merchant || 'Bank Account',
      category: resolveCategory(merchant || 'Bank Account', type, raw.text),
      referenceId: extractReferenceId(combined),
      accountHint: extractAccountHint(combined),
      paymentMethod: extractPaymentMethod(combined, raw.packageName),
      timestamp: raw.postedTime || raw.receivedTime,
      confidence: 'high',
      notes: raw.text,
    };
  }
}

// --------------------------------------------------------------------------
// 6. Generic Financial / UPI Fallback Parser
// --------------------------------------------------------------------------
export class GenericFinancialParser implements NotificationParser {
  readonly id = 'generic-financial';
  readonly name = 'Generic Financial Fallback';

  canParse(raw: RawNotification): boolean {
    const text = `${raw.title} ${raw.text}`.toLowerCase();
    // Must contain currency symbol or financial words
    const hasCurrency =
      text.includes('₹') ||
      text.includes('rs') ||
      text.includes('inr') ||
      text.includes('$') ||
      text.includes('usd') ||
      text.includes('€') ||
      text.includes('eur') ||
      text.includes('£') ||
      text.includes('gbp');
    const hasAction =
      text.includes('debited') ||
      text.includes('credited') ||
      text.includes('paid') ||
      text.includes('spent') ||
      text.includes('received') ||
      text.includes('charged') ||
      text.includes('purchased') ||
      text.includes('withdrawn') ||
      text.includes('upi') ||
      text.includes('card');

    return hasCurrency && hasAction;
  }

  parse(raw: RawNotification, fallbackCurrency: Currency = 'INR'): TransactionCandidate | null {
    const combined = `${raw.title} ${raw.text} ${raw.subtext || ''}`.trim();
    if (isPromotionalOrSpam(combined)) return null;

    const amount = parseAmountToPaise(combined);
    if (!amount) return null;

    const currency = extractCurrency(combined, fallbackCurrency);
    const isCredit = /credited|received|refund|cashback/i.test(combined);
    const direction = isCredit ? 'credit' : 'debit';
    const type: TransactionType = isCredit ? 'income' : 'expense';

    // Merchant extraction
    let merchant = 'Unknown Merchant';
    const match = combined.match(/(?:paid|spent|sent|transferred|to|at|for)\s+(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)?\s*[\d,.]*\s*(?:to|at|for)?\s*([A-Za-z0-9\s.&'-]{2,25})/i);
    if (match && match[1]) {
      merchant = match[1].trim();
    }

    const ref = extractReferenceId(combined);
    const confidence = ref ? 'high' : 'medium';

    return {
      amount,
      currency,
      direction,
      type,
      merchant: merchant || 'Payment',
      category: resolveCategory(merchant || 'Payment', type, raw.text),
      referenceId: ref,
      accountHint: extractAccountHint(combined),
      paymentMethod: extractPaymentMethod(combined, raw.packageName),
      timestamp: raw.postedTime || raw.receivedTime,
      confidence,
      notes: raw.text,
    };
  }
}
