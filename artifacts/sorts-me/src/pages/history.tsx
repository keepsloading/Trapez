import { Check, Pencil, Search, Share2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { bridge } from '@/engine/bridge';
import { getCurrencySymbol } from '@/engine/currency';
import { formatPaise, paiseToNumber, type Transaction } from '@/engine/types';
import { generateExcelXml, downloadFile, type ExportItem } from '@/lib/export-utils';

type FilterOption = 'all' | 'expenses' | 'income' | 'repaid' | 'recurring' | 'this-month' | 'last-month' | 'card' | 'upi';

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(timestamp));
}

function formatDay(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(parsed);
}

function getTxCurrencySymbol(curr?: string): string {
  return getCurrencySymbol(curr);
}

export default function History() {
  const [filters, setFilters] = useState<FilterOption[]>(['all']);
  const [query, setQuery] = useState('');
  const [exported, setExported] = useState(false);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [currencySymbol, setCurrencySymbol] = useState('₹');

  // Category editing state
  const [editingEntry, setEditingEntry] = useState<Transaction | null>(null);
  const [newCategory, setNewCategory] = useState('');
  const [applyToMerchant, setApplyToMerchant] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [settings, txList] = await Promise.all([
        bridge.getSettings(),
        bridge.getTransactions(),
      ]);
      setCurrencySymbol(getCurrencySymbol(settings.currency));
      setTransactions(txList);
    } catch (err) {
      console.error('Failed to load transactions for History:', err);
    }
  }, []);

  useEffect(() => {
    loadData();
    window.addEventListener('sorts-me-update', loadData);
    window.addEventListener('storage', loadData);
    return () => {
      window.removeEventListener('sorts-me-update', loadData);
      window.removeEventListener('storage', loadData);
    };
  }, [loadData]);

  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);

  const filtered = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    const lastMonth = curMonth === 0 ? 11 : curMonth - 1;
    const lastMonthYear = curMonth === 0 ? curYear - 1 : curYear;

    const typeFilters = filters.filter((v) => v === 'expenses' || v === 'income');
    const periodFilters = filters.filter((v) => v === 'this-month' || v === 'last-month');
    const tagFilters = filters.filter((v) => v === 'repaid' || v === 'recurring' || v === 'card' || v === 'upi');

    return transactions
      .filter((tx) => {
        const text = `${tx.merchant} ${tx.category} ${tx.notes ?? ''} ${tx.accountHint ?? ''} ${tx.referenceId ?? ''}`.toLowerCase();
        if (query && !text.includes(query.toLowerCase())) return false;
        if (filters.includes('all')) return true;

        if (typeFilters.length) {
          const isExpense = tx.direction === 'debit' && tx.type === 'expense';
          const isIncome = tx.direction === 'credit' || tx.type === 'income';
          const matchesType = typeFilters.some((f) => (f === 'expenses' ? isExpense : isIncome));
          if (!matchesType) return false;
        }

        if (periodFilters.length) {
          const txDate = new Date(tx.transactionTimestamp);
          const isThisMonth = txDate.getFullYear() === curYear && txDate.getMonth() === curMonth;
          const isLastMonth = txDate.getFullYear() === lastMonthYear && txDate.getMonth() === lastMonth;
          const matchesPeriod = periodFilters.some((f) => (f === 'this-month' ? isThisMonth : isLastMonth));
          if (!matchesPeriod) return false;
        }

        if (tagFilters.length) {
          const isRepaid = tx.type === 'transfer' || tx.notes?.toLowerCase().includes('repaid') || tx.category.toLowerCase().includes('credit card') || tx.merchant.toLowerCase().includes('cred');
          const isRecurring = tx.isRecurring === true;
          const isCard = tx.paymentMethod === 'card' || tx.source.toLowerCase().includes('card') || tx.accountHint?.toLowerCase().includes('card') || /card|visa|mastercard|amex|rupay/i.test(`${tx.notes ?? ''} ${tx.category}`);
          const isUpi = tx.paymentMethod === 'upi' || tx.source.toLowerCase().includes('google pay') || tx.source.toLowerCase().includes('phonepe') || tx.source.toLowerCase().includes('paytm') || /upi|vpa|bhim|@ok|@icici|@ybl/i.test(`${tx.notes ?? ''} ${tx.accountHint ?? ''} ${tx.referenceId ?? ''}`);

          const matchesTag = tagFilters.every((tag) => {
            if (tag === 'repaid') return isRepaid;
            if (tag === 'recurring') return isRecurring;
            if (tag === 'card') return isCard;
            if (tag === 'upi') return isUpi;
            return false;
          });
          if (!matchesTag) return false;
        }

        return true;
      })
      .sort((a, b) => b.transactionTimestamp - a.transactionTimestamp);
  }, [filters, query, transactions]);

  const grouped = useMemo(() => {
    return filtered.reduce<Record<string, Transaction[]>>((groups, entry) => {
      const dateKey = toLocalDateStr(new Date(entry.transactionTimestamp));
      (groups[dateKey] ??= []).push(entry);
      return groups;
    }, {});
  }, [filtered]);

  const spentPaise = useMemo(
    () =>
      filtered
        .filter((entry) => entry.direction === 'debit')
        .reduce((sum, entry) => sum + entry.amount, 0),
    [filtered]
  );

  const earnedPaise = useMemo(
    () =>
      filtered
        .filter((entry) => entry.direction === 'credit')
        .reduce((sum, entry) => sum + entry.amount, 0),
    [filtered]
  );

  const toggleFilter = (value: FilterOption) => {
    if (value === 'all') {
      setFilters(['all']);
      return;
    }
    setFilters((current) => {
      const withoutAll = current.filter((option) => option !== 'all');
      const next = withoutAll.includes(value) ? withoutAll.filter((option) => option !== value) : [...withoutAll, value];
      return next.length ? next : ['all'];
    });
  };

  const filterLabel = useMemo(() => {
    if (filters.includes('all')) return 'All Transactions';
    return filters.map((f) => f.replace('-', ' ')).join(', ');
  }, [filters]);

  const handleExportXlsx = () => {
    const exportItems: ExportItem[] = filtered.map((tx) => ({
      id: tx.id,
      date: toLocalDateStr(new Date(tx.transactionTimestamp)),
      time: formatTime(tx.transactionTimestamp),
      title: tx.merchant,
      category: tx.category,
      kind: tx.direction === 'credit' ? 'earned' : 'spent',
      amount: paiseToNumber(tx.amount),
      currency: tx.currency,
      currencySymbol: getCurrencySymbol(tx.currency),
      tags: [tx.paymentMethod ? tx.paymentMethod.toUpperCase() : '', tx.type, tx.accountHint].filter(Boolean) as string[],
    }));

    const summary = {
      spent: paiseToNumber(spentPaise),
      earned: paiseToNumber(earnedPaise),
      net: paiseToNumber(earnedPaise - spentPaise),
      filterLabel,
    };

    const excelData = generateExcelXml(exportItems, summary, currencySymbol);
    downloadFile(excelData, 'sorts-me-history.xls', 'application/vnd.ms-excel');

    setExported(true);
    window.setTimeout(() => setExported(false), 2500);
  };

  const handleSaveCategory = async () => {
    if (!editingEntry || !newCategory.trim()) return;
    const cleanCat = newCategory.trim();
    await bridge.recategorizeTransaction(editingEntry.id, cleanCat, applyToMerchant);
    setEditingEntry(null);
    await loadData();
    window.dispatchEvent(new Event('sorts-me-update'));
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="mt-1 flex shrink-0 items-center justify-between">
        <div>
          <button
            type="button"
            onClick={handleExportXlsx}
            className="pressable trapezium-action inline-flex shrink-0 items-center gap-1.5 border border-white/14 px-3.5 py-2 text-xs font-semibold text-white/70 hover:text-white"
            data-testid="button-export"
            aria-label="Share XLSX report"
          >
            {exported ? (
              <>
                <Check size={14} className="text-white" />
                <span>Shared XLSX</span>
              </>
            ) : (
              <>
                <Share2 size={14} />
                <span>Share XLSX</span>
              </>
            )}
          </button>
        </div>
        <label className="search-expand trapezium-action ml-4 flex h-9 min-w-0 flex-1 items-center gap-2.5 pl-6 pr-4 text-white/70">
          <Search size={15} className="shrink-0" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-xs leading-none text-white outline-none placeholder:text-white/35"
            placeholder="Search"
            aria-label="Search history"
            data-testid="input-search-history"
          />
        </label>
      </div>

      <div className="history-filter-scroll slim-scrollbar mt-6 flex shrink-0 gap-2 overflow-x-auto pb-2" aria-label="Filter history">
        {(
          [
            'all',
            'expenses',
            'income',
            'repaid',
            'recurring',
            'this-month',
            'last-month',
            'card',
            ...(currencySymbol === '₹' ? (['upi'] as const) : []),
          ] as FilterOption[]
        ).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => toggleFilter(value)}
            className={`pressable trapezium-action shrink-0 whitespace-nowrap px-4 py-2 text-xs font-semibold capitalize ${filters.includes(value) ? 'bg-white text-[#00011B]' : 'text-white/65 hover:text-white'}`}
            aria-pressed={filters.includes(value)}
            data-testid={`filter-${value}`}
          >
            {value === 'upi' ? 'UPI' : value === 'all' ? 'All' : value.replace('-', ' ')}
          </button>
        ))}
      </div>

      <div className="slim-scrollbar mt-6 min-h-0 flex-1 space-y-8 overflow-y-auto pb-6 pr-1 mr-1">
        {Object.entries(grouped).map(([date, entries], groupIndex) => (
          <section key={date} className={`trapezium-info-frame reveal reveal-delay-${Math.min(groupIndex + 1, 4)} px-10 pb-6 pt-6`} aria-labelledby={`history-${date}`}>
            <div className="mb-3 flex items-center justify-between">
              <h2 id={`history-${date}`} className="text-sm font-semibold">
                {date === todayStr ? 'Today' : formatDay(date)}
              </h2>
            </div>
            <div className="divide-y divide-white/12 border-y border-white/12">
              {entries.map((entry) => (
                <div key={entry.id} className="flex items-center gap-3 py-3.5" data-testid={`row-history-${entry.id}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{entry.merchant}</p>
                    <p className="truncate text-[11px] text-white/45 flex items-center gap-1.5">
                      <span>{entry.category}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEntry(entry);
                          setNewCategory(entry.category);
                          setApplyToMerchant(true);
                        }}
                        className="pressable inline-flex items-center p-0.5 text-white/40 hover:text-white transition-colors"
                        aria-label={`Edit category for ${entry.merchant}`}
                        data-testid={`button-edit-category-${entry.id}`}
                      >
                        <Pencil size={10} />
                      </button>
                      {entry.paymentMethod && entry.paymentMethod !== 'other' ? (
                        <span className="ml-1 inline-block border border-white/14 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/70">
                          {entry.paymentMethod}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold">
                      {entry.direction === 'credit' ? '+' : '−'}
                      {formatPaise(entry.amount, false, getTxCurrencySymbol(entry.currency))}
                    </p>
                    <p className="mt-1 text-xs text-white/42">{formatTime(entry.transactionTimestamp)}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
        {!filtered.length && (
          <div className="trapezium-info-frame-dashed px-6 py-12 text-center" data-testid="empty-history">
            <p className="text-sm font-semibold">Nothing here yet.</p>
            <p className="mt-2 text-xs text-white/45">Try another filter or search.</p>
          </div>
        )}
      </div>

      {/* Category Editor Modal */}
      {editingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="trapezium-action-frame w-full max-w-[340px] bg-[#00011B] p-6 space-y-4 border border-white/25 shadow-2xl">
            <div className="text-center space-y-1">
              <h3 className="text-sm font-semibold tracking-wide text-white">Edit Category</h3>
              <p className="text-xs text-white/60 truncate">{editingEntry.merchant}</p>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-white/70">Category Name</label>
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="e.g. General, Groceries, Dining"
                className="w-full mt-1.5 border-b border-white/25 bg-transparent py-1 text-xs font-semibold text-white outline-none focus:border-white"
                autoFocus
                data-testid="input-edit-category-name"
              />
            </div>
            {/* Quick select presets */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {['General', 'Groceries', 'Dining', 'Shopping', 'Bills', 'Transport', 'Entertainment', 'Healthcare', 'Salary', 'Transfer'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewCategory(cat)}
                  className={`pressable trapezium-action px-2.5 py-1 text-[10px] font-medium ${
                    newCategory.toLowerCase() === cat.toLowerCase()
                      ? 'bg-white text-[#00011B]'
                      : 'border border-white/14 text-white/65 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 pt-2 cursor-pointer text-left">
              <input
                type="checkbox"
                checked={applyToMerchant}
                onChange={(e) => setApplyToMerchant(e.target.checked)}
                className="rounded border-white/30 bg-transparent text-white focus:ring-0"
              />
              <span className="text-[11px] text-white/70">Apply to all from this merchant</span>
            </label>
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={handleSaveCategory}
                disabled={!newCategory.trim()}
                className="pressable trapezium-action w-full py-2.5 text-xs font-semibold bg-white text-[#00011B] hover:bg-white/90 disabled:opacity-40"
                data-testid="button-save-category"
              >
                Save Category
              </button>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="pressable trapezium-action w-full py-2 text-xs font-semibold border border-white/14 text-white/50 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
