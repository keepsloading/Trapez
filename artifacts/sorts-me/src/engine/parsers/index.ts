import type { RawNotification, TransactionCandidate } from '../types';
import type { NotificationParser } from './parser-interface';
import {
  GooglePayParser,
  PhonePeParser,
  PaytmParser,
  CredParser,
  BankSmsParser,
  GenericFinancialParser,
} from './app-parsers';

export * from './parser-interface';
export * from './app-parsers';

export class ParserRegistry {
  private parsers: NotificationParser[] = [];

  constructor() {
    // Register parsers in priority order: app-specific first, then bank SMS, then generic fallback
    this.parsers = [
      new GooglePayParser(),
      new PhonePeParser(),
      new PaytmParser(),
      new CredParser(),
      new BankSmsParser(),
      new GenericFinancialParser(),
    ];
  }

  registerParser(parser: NotificationParser) {
    this.parsers.unshift(parser);
  }

  parse(raw: RawNotification, fallbackCurrency?: import('../types').Currency): { candidate: TransactionCandidate | null; sourceName: string } {
    for (const parser of this.parsers) {
      if (parser.canParse(raw)) {
        const candidate = parser.parse(raw, fallbackCurrency);
        if (candidate) {
          return { candidate, sourceName: parser.name };
        }
      }
    }

    return { candidate: null, sourceName: 'Unparsed' };
  }
}

export const defaultParserRegistry = new ParserRegistry();

export function parseNotification(raw: RawNotification, fallbackCurrency?: import('../types').Currency): TransactionCandidate | null {
  return defaultParserRegistry.parse(raw, fallbackCurrency).candidate;
}

