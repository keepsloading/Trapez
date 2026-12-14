import type { Currency } from './types';

export interface CountryInfo {
  countryCode: string;
  countryName: string;
  currency: Currency;
  currencySymbol: string;
}

export const COUNTRY_DATA: Record<string, CountryInfo> = {
  IN: {
    countryCode: 'IN',
    countryName: 'India',
    currency: 'INR',
    currencySymbol: '₹',
  },
  US: {
    countryCode: 'US',
    countryName: 'United States',
    currency: 'USD',
    currencySymbol: '$',
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    currency: 'GBP',
    currencySymbol: '£',
  },
  EU: {
    countryCode: 'EU',
    countryName: 'Eurozone',
    currency: 'EUR',
    currencySymbol: '€',
  },
};

/**
 * Detects the country and currency from the device's timezone and locale.
 */
export function detectLocalCountry(): CountryInfo {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (typeof navigator !== 'undefined' ? navigator.language : '') || '';

    // 1. India Detection
    if (
      timeZone.includes('Kolkata') ||
      timeZone.includes('Calcutta') ||
      timeZone === 'IST' ||
      lang.endsWith('-IN')
    ) {
      return COUNTRY_DATA.IN;
    }

    // 2. United Kingdom Detection
    if (timeZone.includes('London') || lang.endsWith('-GB')) {
      return COUNTRY_DATA.GB;
    }

    // 3. United States Detection
    if (
      timeZone.startsWith('America/') ||
      timeZone.startsWith('US/') ||
      lang.endsWith('-US')
    ) {
      return COUNTRY_DATA.US;
    }

    // 4. Eurozone Detection
    if (
      timeZone.startsWith('Europe/') ||
      lang.endsWith('-FR') ||
      lang.endsWith('-DE') ||
      lang.endsWith('-IT') ||
      lang.endsWith('-ES')
    ) {
      return COUNTRY_DATA.EU;
    }
  } catch (err) {
    console.warn('Could not detect local country:', err);
  }

  // Fallback to India for Trapez's default region
  return COUNTRY_DATA.IN;
}

/**
 * Checks whether the detected country differs from the saved country / currency.
 */
export function isCountryChanged(currentCurrency: Currency, detected: CountryInfo): boolean {
  return currentCurrency !== detected.currency;
}
