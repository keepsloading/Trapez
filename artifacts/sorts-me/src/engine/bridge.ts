import { localDb } from './db';
import { ledger } from './ledger';
import type {
  BalanceSummary,
  FilterOptions,
  RawNotification,
  TodaySummary,
  Transaction,
  UserSettings,
} from './types';

export interface ISortsMeBridge {
  getSettings(): Promise<UserSettings>;
  updateSettings(partial: Partial<UserSettings>): Promise<UserSettings>;
  getBalanceSummary(): Promise<BalanceSummary>;
  getTodaySummary(targetDate?: Date): Promise<TodaySummary>;
  getTransactions(options?: FilterOptions): Promise<Transaction[]>;
  recategorizeTransaction(id: string, newCategory: string, applyToMerchant?: boolean): Promise<void>;
  isNotificationPermissionGranted(): Promise<boolean>;
  requestNotificationPermission(): Promise<void>;
  isDndPermissionGranted(): Promise<boolean>;
  requestDndPermission(): Promise<void>;
  ingestNotification(raw: RawNotification): Promise<{ transaction: Transaction | null; isDuplicate: boolean }>;
}

/**
 * Android Native JavascriptInterface declaration
 */
declare global {
  interface Window {
    AndroidSortsMe?: {
      getSettings(): string; // JSON
      updateSettings(json: string): string; // JSON
      getBalanceSummary(): string; // JSON
      getTodaySummary(dateTimestamp: number): string; // JSON
      getTransactions(jsonOptions: string): string; // JSON
      recategorize(id: string, newCategory: string, applyToMerchant: boolean): void;
      isNotificationPermissionGranted(): boolean;
      requestNotificationPermission(): void;
      isDndPermissionGranted?(): boolean;
      requestDndPermission?(): void;
      ingestNotification(jsonRaw: string): string; // JSON
      shareExport(content: string, filename: string, mimeType: string): void;
    };
  }
}

class SortsMeBridgeImpl implements ISortsMeBridge {
  private isNative(): boolean {
    return typeof window !== 'undefined' && Boolean(window.AndroidSortsMe);
  }

  async getSettings(): Promise<UserSettings> {
    if (this.isNative()) {
      try {
        const json = window.AndroidSortsMe!.getSettings();
        return JSON.parse(json);
      } catch (e) {
        console.error('Failed to get settings from native bridge:', e);
      }
    }
    return localDb.getSettings();
  }

  async updateSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
    if (this.isNative()) {
      try {
        const json = window.AndroidSortsMe!.updateSettings(JSON.stringify(partial));
        return JSON.parse(json);
      } catch (e) {
        console.error('Failed to update settings via native bridge:', e);
      }
    }
    return localDb.updateSettings(partial);
  }

  async getBalanceSummary(): Promise<BalanceSummary> {
    if (this.isNative()) {
      try {
        const json = window.AndroidSortsMe!.getBalanceSummary();
        return JSON.parse(json);
      } catch (e) {
        console.error('Failed to get balance from native bridge:', e);
      }
    }
    return ledger.getBalanceSummary();
  }

  async getTodaySummary(targetDate: Date = new Date()): Promise<TodaySummary> {
    if (this.isNative()) {
      try {
        const json = window.AndroidSortsMe!.getTodaySummary(targetDate.getTime());
        return JSON.parse(json);
      } catch (e) {
        console.error('Failed to get today summary from native bridge:', e);
      }
    }
    return ledger.getDaySummary(targetDate);
  }

  async getTransactions(options: FilterOptions = {}): Promise<Transaction[]> {
    if (this.isNative()) {
      try {
        const json = window.AndroidSortsMe!.getTransactions(JSON.stringify(options));
        return JSON.parse(json);
      } catch (e) {
        console.error('Failed to query transactions from native bridge:', e);
      }
    }
    return localDb.queryTransactions({
      query: options.query,
      categories: options.categories,
      types: options.types,
      limit: options.limit,
      offset: options.offset,
    });
  }

  async recategorizeTransaction(
    id: string,
    newCategory: string,
    applyToMerchant = true
  ): Promise<void> {
    if (this.isNative()) {
      try {
        window.AndroidSortsMe!.recategorize(id, newCategory, applyToMerchant);
        return;
      } catch (e) {
        console.error('Failed to recategorize via native bridge:', e);
      }
    }
    return ledger.recategorize(id, newCategory, applyToMerchant);
  }

  async isNotificationPermissionGranted(): Promise<boolean> {
    if (this.isNative()) {
      try {
        return window.AndroidSortsMe!.isNotificationPermissionGranted();
      } catch {
        return false;
      }
    }
    // Web fallback: check settings
    const settings = await localDb.getSettings();
    return settings.notificationPermissionGranted;
  }

  async requestNotificationPermission(): Promise<void> {
    if (this.isNative()) {
      try {
        window.AndroidSortsMe!.requestNotificationPermission();
        return;
      } catch (e) {
        console.error('Failed to launch notification permission intent:', e);
      }
    }
    // Web fallback: simulate grant
    await localDb.updateSettings({ notificationPermissionGranted: true });
  }

  async isDndPermissionGranted(): Promise<boolean> {
    if (this.isNative() && typeof window.AndroidSortsMe?.isDndPermissionGranted === 'function') {
      try {
        return window.AndroidSortsMe.isDndPermissionGranted();
      } catch {
        return false;
      }
    }
    const settings = await localDb.getSettings();
    return Boolean(settings.dndPermissionGranted);
  }

  async requestDndPermission(): Promise<void> {
    if (this.isNative() && typeof window.AndroidSortsMe?.requestDndPermission === 'function') {
      try {
        window.AndroidSortsMe.requestDndPermission();
        return;
      } catch (e) {
        console.error('Failed to launch DND permission intent:', e);
      }
    }
    await localDb.updateSettings({ dndPermissionGranted: true });
  }

  async ingestNotification(raw: RawNotification): Promise<{ transaction: Transaction | null; isDuplicate: boolean }> {
    if (this.isNative()) {
      try {
        const json = window.AndroidSortsMe!.ingestNotification(JSON.stringify(raw));
        return JSON.parse(json);
      } catch (e) {
        console.error('Failed to ingest notification via native bridge:', e);
      }
    }
    const res = await ledger.ingestNotification(raw);
    return { transaction: res.transaction, isDuplicate: res.isDuplicate };
  }
}

export const bridge = new SortsMeBridgeImpl();
