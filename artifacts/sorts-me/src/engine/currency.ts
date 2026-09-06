import type { Currency } from './types';

/**
 * Standard offline reference exchange rates against USD base (1.0).
 * Updated with current realistic market benchmark values:
 * - 1 USD = 86.50 INR
 * - 1 EUR = 0.92 USD (1 EUR ≈ 94.00 INR)
 * - 1 GBP = 0.79 USD (1 GBP ≈ 110.00 INR)
 */
export const EXCHANGE_RATES_TO_USD: Record<Currency, number> = {
  USD: 1.0,
  EUR: 0.92,
  GBP: 0.79,
  INR: 86.5,
};

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

export const CURRENCY_NAMES: Record<Currency, string> = {
  INR: 'Indian Rupee',
  USD: 'US Dollar',
  EUR: 'Euro',
  GBP: 'British Pound',
};

/**
 * Returns the standard display symbol for a currency.
 */
export function getCurrencySymbol(curr?: string): string {
  if (curr === 'USD') return '$';
  if (curr === 'EUR') return '€';
  if (curr === 'GBP') return '£';
  return '₹';
}

/**
 * Converts integer minor units (paise/cents/pence) between two currencies.
 * Prevents floating point drift and ensures accurate rounded minor units.
 *
 * @param amountMinor Amount in integer minor units of the source currency
 * @param from Source currency
 * @param to Target currency
 * @returns Converted integer minor units in the target currency
 */
export function convertCurrency(
  amountMinor: number,
  from: Currency = 'INR',
  to: Currency = 'INR'
): number {
  if (!amountMinor || from === to) return amountMinor;

  const rateFrom = EXCHANGE_RATES_TO_USD[from] ?? 1.0;
  const rateTo = EXCHANGE_RATES_TO_USD[to] ?? 1.0;

  // 1. Convert source minor units to base USD major units
  // E.g. for INR (rate = 86.5): 86500 paise / (86.5 * 100) = 10.00 USD
  const amountInUSD = amountMinor / (rateFrom * 100);

  // 2. Convert base USD major units to target minor units
  // E.g. for EUR (rate = 0.92): 10.00 USD * 0.92 * 100 = 920 cents
  const targetMinor = Math.round(amountInUSD * rateTo * 100);

  return Math.max(0, targetMinor);
}

/**
 * Converts major units (dollars, rupees) between two currencies.
 */
export function convertMajorAmount(
  amountMajor: number,
  from: Currency = 'INR',
  to: Currency = 'INR'
): number {
  if (!amountMajor || from === to) return amountMajor;
  const minor = Math.round(amountMajor * 100);
  const convertedMinor = convertCurrency(minor, from, to);
  return convertedMinor / 100;
}

/**
 * Formats an amount in minor units (paise/cents) into a clean display string
 * with the correct currency symbol and appropriate locale number grouping.
 */
export function formatCurrencyAmount(
  amountMinor: number,
  currency: Currency = 'INR',
  hidden = false
): string {
  if (hidden) return '••••';

  const isNegative = amountMinor < 0;
  const absMinor = Math.abs(amountMinor);
  const major = Math.floor(absMinor / 100);
  const minor = absMinor % 100;
  const minorStr = minor.toString().padStart(2, '0');
  const sign = isNegative ? '−' : '';
  const symbol = getCurrencySymbol(currency);

  // Use Indian grouping (lakhs/crores) for INR, standard 3-digit comma grouping for USD/EUR/GBP
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const majorFormatted = major.toLocaleString(locale);

  return `${sign}${symbol}${majorFormatted}.${minorStr}`;
}
