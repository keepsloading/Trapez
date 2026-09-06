import type { Currency, PaymentMethod, RawNotification, TransactionCandidate } from '../types';

export interface NotificationParser {
  readonly id: string;
  readonly name: string;
  readonly supportedPackages?: string[];

  canParse(raw: RawNotification): boolean;
  parse(raw: RawNotification, fallbackCurrency?: Currency): TransactionCandidate | null;
}

/**
 * Parses Indian & Global formatted currency strings to integer minor units (paise/cents).
 * e.g. "₹1,25,450.50" -> 12545050
 * e.g. "$48.20" -> 4820
 * e.g. "€15.00" -> 1500
 * e.g. "£9.99" -> 999
 * e.g. "Rs. 48.20" -> 4820
 */
export function parseAmountToPaise(rawText: string): number | null {
  if (!rawText) return null;

  // Match currency pattern: ₹, Rs, Rs., INR, $, USD, €, EUR, £, GBP followed by numbers with optional commas and decimals
  const match =
    rawText.match(/(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*([\d,]+(?:\.\d{1,2})?)/i) ||
    rawText.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)/i) ||
    rawText.match(/(?:paid|spent|debited|sent|credited|amount of|charge of|withdrawn)\s*(?:of\s*)?([\d,]+(?:\.\d{1,2})?)/i);

  if (!match || !match[1]) return null;

  const sanitized = match[1].replace(/,/g, '');
  const val = parseFloat(sanitized);
  if (isNaN(val) || val <= 0) return null;

  return Math.round(val * 100);
}

/**
 * Extracts Currency ('INR' | 'USD' | 'EUR' | 'GBP') from notification text, defaulting to fallback.
 */
export function extractCurrency(text: string, fallback: Currency = 'INR'): Currency {
  if (/\$|\busd\b/i.test(text)) return 'USD';
  if (/€|\beur\b|\beuro\b/i.test(text)) return 'EUR';
  if (/£|\bgbp\b|\bpound\b/i.test(text)) return 'GBP';
  if (/₹|\brs\.?|\binr\b/i.test(text)) return 'INR';
  return fallback;
}

/**
 * Extracts Payment Method: 'upi' | 'card' | 'netbanking' | 'atm' | 'wallet' | 'cash' | 'other'
 */
export function extractPaymentMethod(text: string, packageName: string = ''): PaymentMethod {
  const lowerText = text.toLowerCase();
  const lowerPkg = packageName.toLowerCase();

  // 1. UPI detection (apps, handles, standard tags, 12-digit RRN)
  if (
    lowerPkg.includes('nbu.paisa') ||
    lowerPkg.includes('phonepe') ||
    lowerPkg.includes('paytm') ||
    lowerPkg.includes('bhim') ||
    lowerPkg.includes('npci.upiapp') ||
    lowerPkg.includes('dreamplug') ||
    lowerPkg.includes('jupiter') ||
    lowerPkg.includes('epifi') ||
    lowerPkg.includes('mobikwik') ||
    lowerPkg.includes('freecharge') ||
    lowerPkg.includes('sbi.upi') ||
    lowerPkg.includes('upi') ||
    /\b(?:upi|vpa|bhim|gpay|phonepe|paytm)\b/i.test(lowerText) ||
    /@[a-zA-Z0-9._-]+/.test(lowerText) ||
    /(?:via|using|through|towards|to|info:?)\s*upi/i.test(lowerText) ||
    /upi\s*(?:ref|rrn|txn|id|#)/i.test(lowerText) ||
    /\b\d{12}\b/.test(lowerText)
  ) {
    return 'upi';
  }

  // 2. Card detection (Debit Card, Credit Card, Card ending, Visa, Mastercard, Amex, RuPay)
  if (
    lowerText.includes('credit card') ||
    lowerText.includes('debit card') ||
    lowerText.includes('card ending') ||
    lowerText.includes('card ending in') ||
    lowerText.includes('visa card') ||
    lowerText.includes('mastercard') ||
    lowerText.includes('rupay card') ||
    lowerText.includes('amex') ||
    /card\s*(?:no\.?|xx|\*|#)?\s*[*xX-]*\d{4}/i.test(lowerText) ||
    /using\s+(?:your\s+)?card/i.test(lowerText)
  ) {
    return 'card';
  }

  // 3. ATM cash withdrawal
  if (lowerText.includes('atm') || lowerText.includes('cash withdraw')) {
    return 'atm';
  }

  // 4. NetBanking / Wire transfer
  if (
    lowerText.includes('netbanking') ||
    lowerText.includes('net banking') ||
    lowerText.includes('neft') ||
    lowerText.includes('rtgs') ||
    lowerText.includes('imps')
  ) {
    return 'netbanking';
  }

  // 5. Wallet
  if (lowerText.includes('wallet') || lowerText.includes('apple cash')) {
    return 'wallet';
  }

  return 'other';
}

/**
 * Extracts 12-digit UPI reference numbers or alphanumeric transaction IDs.
 */
export function extractReferenceId(text: string): string | undefined {
  // UPI Ref No is standard 12 digits: e.g. "UPI Ref No 425368192837" or "UPI/425368192837"
  const upiMatch =
    text.match(/(?:upi\s*(?:ref|rrn|txn)?(?:\s*(?:no|id|#))?[:\/\s]+)(\d{12})/i) ||
    text.match(/\b(\d{12})\b/);
  if (upiMatch && upiMatch[1]) {
    return upiMatch[1];
  }

  // Alphanumeric Txn ID e.g. "Txn ID: T24090612345678" or "Ref: 9876543210"
  const txnMatch = text.match(/(?:txn|transaction|ref|reference)\s*(?:id|no)?[:\s]+([A-Za-z0-9_-]{8,25})/i);
  if (txnMatch && txnMatch[1]) {
    return txnMatch[1];
  }

  return undefined;
}

/**
 * Extracts account or card hints e.g. "Card **1234", "A/C **5678", "ending in 4321"
 */
export function extractAccountHint(text: string): string | undefined {
  // Check if it specifies Card
  const cardMatch = text.match(/(?:card|credit card|debit card)\s*(?:ending\s*(?:in)?)?\s*(?:no\.?)?\s*[*xX-]*(\d{4})/i);
  if (cardMatch && cardMatch[1]) {
    return `Card **${cardMatch[1]}`;
  }

  const acctMatch = text.match(/(?:a\/c|acct|account|ending)\s*(?:no\.?)?\s*[*xX-]*(\d{4})/i);
  if (acctMatch && acctMatch[1]) {
    return `A/C **${acctMatch[1]}`;
  }

  // Check UPI VPA handle
  const vpaMatch = text.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9]+)/);
  if (vpaMatch && vpaMatch[1]) {
    return `UPI · ${vpaMatch[1]}`;
  }

  return undefined;
}

