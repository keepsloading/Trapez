import type {
  CategoryRule,
  RawNotification,
  Transaction,
  UserSettings,
} from './types';

const DB_NAME = 'sorts_me_ledger_db';
const DB_VERSION = 1;

export class SortsMeDatabase {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      // Check if IndexedDB is available (browser / webview)
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is not available in this environment'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // 1. Raw Notifications Store
        if (!db.objectStoreNames.contains('raw_notifications')) {
          const rawStore = db.createObjectStore('raw_notifications', { keyPath: 'id' });
          rawStore.createIndex('contentHash', 'contentHash', { unique: false });
          rawStore.createIndex('postedTime', 'postedTime', { unique: false });
          rawStore.createIndex('processingStatus', 'processingStatus', { unique: false });
        }

        // 2. Transactions Ledger Store
        if (!db.objectStoreNames.contains('transactions')) {
          const txnStore = db.createObjectStore('transactions', { keyPath: 'id' });
          txnStore.createIndex('idempotencyKey', 'idempotencyKey', { unique: true });
          txnStore.createIndex('referenceId', 'referenceId', { unique: false });
          txnStore.createIndex('transactionTimestamp', 'transactionTimestamp', { unique: false });
          txnStore.createIndex('type', 'type', { unique: false });
          txnStore.createIndex('category', 'category', { unique: false });
          txnStore.createIndex('direction', 'direction', { unique: false });
        }

        // 3. User Settings Store
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }

        // 4. Category Rules Store
        if (!db.objectStoreNames.contains('category_rules')) {
          const ruleStore = db.createObjectStore('category_rules', { keyPath: 'id', autoIncrement: true });
          ruleStore.createIndex('merchantPattern', 'merchantPattern', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    return this.dbPromise;
  }

  // ------------------------------------------------------------------------
  // Raw Notifications
  // ------------------------------------------------------------------------
  async insertRawNotification(raw: RawNotification): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('raw_notifications', 'readwrite');
      const store = tx.objectStore('raw_notifications');
      store.put(raw);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getRawNotificationByHash(hash: string): Promise<RawNotification | null> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('raw_notifications', 'readonly');
      const store = tx.objectStore('raw_notifications');
      const index = store.index('contentHash');
      const req = index.get(hash);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  // ------------------------------------------------------------------------
  // Transactions
  // ------------------------------------------------------------------------
  async saveTransaction(txn: Transaction): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('transactions', 'readwrite');
      const store = tx.objectStore('transactions');
      store.put(txn);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getTransactionById(id: string): Promise<Transaction | null> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('transactions', 'readonly');
      const store = tx.objectStore('transactions');
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async getAllTransactions(): Promise<Transaction[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('transactions', 'readonly');
      const store = tx.objectStore('transactions');
      const index = store.index('transactionTimestamp');
      // Cursor in reverse to get newest first
      const req = index.openCursor(null, 'prev');
      const results: Transaction[] = [];

      req.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
        if (cursor) {
          results.push(cursor.value);
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      req.onerror = () => reject(req.error);
    });
  }

  async getRecentTransactions(limit = 100): Promise<Transaction[]> {
    const all = await this.getAllTransactions();
    return all.slice(0, limit);
  }

  async queryTransactions(options: {
    query?: string;
    categories?: string[];
    types?: string[];
    startDate?: number;
    endDate?: number;
    limit?: number;
    offset?: number;
  }): Promise<Transaction[]> {
    const all = await this.getAllTransactions();

    let filtered = all.filter((txn) => {
      // Search query against merchant, notes, reference
      if (options.query && options.query.trim()) {
        const q = options.query.toLowerCase();
        const searchCorpus = `${txn.merchant} ${txn.category} ${txn.notes || ''} ${txn.referenceId || ''}`.toLowerCase();
        if (!searchCorpus.includes(q)) return false;
      }

      // Categories filter
      if (options.categories && options.categories.length > 0) {
        if (!options.categories.includes('all') && !options.categories.includes(txn.category)) {
          return false;
        }
      }

      // Types filter
      if (options.types && options.types.length > 0) {
        if (!options.types.includes(txn.type)) {
          return false;
        }
      }

      // Date range filter
      if (options.startDate && txn.transactionTimestamp < options.startDate) return false;
      if (options.endDate && txn.transactionTimestamp > options.endDate) return false;

      return true;
    });

    const offset = options.offset || 0;
    const limit = options.limit || 500;
    return filtered.slice(offset, offset + limit);
  }

  // ------------------------------------------------------------------------
  // User Settings
  // ------------------------------------------------------------------------
  async getSettings(): Promise<UserSettings> {
    const defaultSettings: UserSettings = {
      name: '',
      startingBalance: 0,
      dailyBudget: 8000, // ₹80.00
      onboardingCompleted: false,
      onboardingStep: 1,
      currency: 'INR',
      notificationPermissionGranted: false,
    };

    try {
      const db = await this.open();
      return new Promise((resolve) => {
        const tx = db.transaction('settings', 'readonly');
        const store = tx.objectStore('settings');
        const req = store.get('user_settings');
        req.onsuccess = () => {
          if (req.result && req.result.value) {
            resolve({ ...defaultSettings, ...req.result.value });
          } else {
            resolve(defaultSettings);
          }
        };
        req.onerror = () => resolve(defaultSettings);
      });
    } catch {
      return defaultSettings;
    }
  }

  async updateSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
    const current = await this.getSettings();
    const updated: UserSettings = { ...current, ...partial };

    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('settings', 'readwrite');
      const store = tx.objectStore('settings');
      store.put({ key: 'user_settings', value: updated });
      tx.oncomplete = () => resolve(updated);
      tx.onerror = () => reject(tx.error);
    });
  }

  // ------------------------------------------------------------------------
  // Category Rules
  // ------------------------------------------------------------------------
  async getCategoryRules(): Promise<CategoryRule[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('category_rules', 'readonly');
      const store = tx.objectStore('category_rules');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async addCategoryRule(rule: Omit<CategoryRule, 'updatedAt'>): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('category_rules', 'readwrite');
      const store = tx.objectStore('category_rules');
      store.put({ ...rule, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

export const localDb = new SortsMeDatabase();
