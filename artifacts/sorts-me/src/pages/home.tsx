import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { bridge } from '@/engine/bridge';
import { getCurrencySymbol } from '@/engine/currency';
import { formatPaise, type Currency, type Transaction } from '@/engine/types';

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDay(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(parsed);
}

export default function Home() {
  const [, setLocation] = useLocation();
  const [hidden, setHidden] = useState(false);
  const [dayIndex, setDayIndex] = useState(0);

  const [userName, setUserName] = useState('John');
  const [totalBalancePaise, setTotalBalancePaise] = useState(65000);
  const [budgetPaise, setBudgetPaise] = useState(8000);
  const [currentCurrency, setCurrentCurrency] = useState<Currency>('INR');
  const [currencySymbol, setCurrencySymbol] = useState('₹');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [spentOverride, setSpentOverride] = useState<number | undefined>(undefined);

  const loadData = useCallback(async () => {
    try {
      const [settings, balanceSummary, txList] = await Promise.all([
        bridge.getSettings(),
        bridge.getBalanceSummary(),
        bridge.getTransactions(),
      ]);

      const cur = settings.currency || 'INR';
      setUserName(settings.name || 'John');
      setBudgetPaise(settings.dailyBudget ?? 8000);
      setTotalBalancePaise(balanceSummary.currentBalancePaise);
      setCurrentCurrency(cur);
      setCurrencySymbol(getCurrencySymbol(cur));
      setSpentOverride(settings.spentTodayOverride);
      setTransactions(txList);
    } catch (err) {
      console.error('Failed to load ledger data for Home:', err);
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

  const transactionDates = useMemo(() => {
    const set = new Set<string>();
    set.add(todayStr);
    transactions.forEach((tx) => {
      const d = toLocalDateStr(new Date(tx.transactionTimestamp));
      set.add(d);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [todayStr, transactions]);

  const selectedDate = transactionDates[dayIndex] ?? todayStr;

  const selectedDayEntries = useMemo(
    () =>
      transactions.filter(
        (tx) => toLocalDateStr(new Date(tx.transactionTimestamp)) === selectedDate
      ),
    [selectedDate, transactions]
  );

  const selectedDayExpensePaise = useMemo(
    () =>
      selectedDayEntries
        .filter((tx) => tx.direction === 'debit' && tx.type === 'expense' && (tx.currency || 'INR') === currentCurrency)
        .reduce((sum, tx) => sum + tx.amount, 0),
    [selectedDayEntries, currentCurrency]
  );

  const spent = useMemo(() => {
    if (dayIndex === 0 && spentOverride !== undefined) {
      return spentOverride;
    }
    return selectedDayExpensePaise;
  }, [dayIndex, spentOverride, selectedDayExpensePaise]);

  const dailyTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    let running = totalBalancePaise;
    transactionDates.forEach((date, index) => {
      if (index === 0) {
        totals[date] = totalBalancePaise;
      } else {
        const onDate = transactions.filter(
          (t) => toLocalDateStr(new Date(t.transactionTimestamp)) === date && (t.currency || 'INR') === currentCurrency
        );
        const spentOnDate = onDate
          .filter((t) => t.direction === 'debit' && t.type === 'expense')
          .reduce((s, t) => s + t.amount, 0);
        running = running + spentOnDate;
        totals[date] = running;
      }
    });
    return totals;
  }, [currentCurrency, totalBalancePaise, transactionDates, transactions]);

  const dayTotal = dailyTotals[selectedDate] ?? totalBalancePaise;
  const remaining = Math.max(budgetPaise - spent, 0);
  const progress = budgetPaise > 0 ? Math.min(Math.max(remaining / budgetPaise, 0), 1) : 0;
  const remainingLength = progress * 100;
  const dayLabel = dayIndex === 0 ? 'Today' : dayIndex === 1 ? 'Yesterday' : formatDay(selectedDate);
  const budgetExceeded = spent > budgetPaise;

  const [greeting, setGreeting] = useState(() => {
    const hour = new Date().getHours();
    if (hour >= 23 || hour < 5) return `Up Late, ${userName}?`;
    if (hour >= 5 && hour < 8) return `Up Early, ${userName}?`;
    if (hour >= 8 && hour < 12) return `Morning, ${userName}`;
    if (hour >= 12 && hour < 17) return `Afternoon, ${userName}`;
    return `Evening, ${userName}`;
  });

  useEffect(() => {
    const updateGreeting = () => {
      const hour = new Date().getHours();
      if (hour >= 23 || hour < 5) setGreeting(`Up Late, ${userName}?`);
      else if (hour >= 5 && hour < 8) setGreeting(`Up Early, ${userName}?`);
      else if (hour >= 8 && hour < 12) setGreeting(`Morning, ${userName}`);
      else if (hour >= 12 && hour < 17) setGreeting(`Afternoon, ${userName}`);
      else setGreeting(`Evening, ${userName}`);
    };
    updateGreeting();
    const timer = setInterval(updateGreeting, 60000);
    return () => clearInterval(timer);
  }, [userName]);

  return (
    <div className="pb-4">
      <div className="mt-1 flex items-center justify-center gap-5">
        <button
          type="button"
          onClick={() => setDayIndex((index) => Math.min(index + 1, transactionDates.length - 1))}
          className="pressable grid size-8 place-items-center text-white/55 hover:text-white disabled:opacity-25"
          aria-label="Previous day"
          disabled={dayIndex >= transactionDates.length - 1}
          data-testid="button-previous-day"
        >
          <ChevronLeft size={18} />
        </button>
        <span className="min-w-[92px] text-center text-sm font-semibold" data-testid="text-selected-day">
          {dayLabel}
        </span>
        <button
          type="button"
          onClick={() => setDayIndex((index) => Math.max(index - 1, 0))}
          className="pressable grid size-8 place-items-center text-white/55 hover:text-white disabled:opacity-25"
          aria-label="Next day"
          disabled={dayIndex === 0}
          data-testid="button-next-day"
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <section className="reveal relative mt-5" aria-labelledby="budget-heading">
        <div className="relative mx-auto flex max-w-[390px] items-center justify-center">
          <div className="relative size-[258px] sm:size-[290px]">
            <svg viewBox="0 0 260 260" className="size-full" aria-hidden="true">
              <polygon
                points="18,18 242,18 208,242 52,242"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="13"
                strokeLinejoin="round"
                pathLength="100"
              />
              <polygon
                points="18,18 242,18 208,242 52,242"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="13"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={100 - remainingLength}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <p id="budget-heading" className="text-xs text-white/60">Remaining</p>
              <p className="mt-2 text-3xl font-semibold tracking-[-0.07em]">
                {formatPaise(remaining, hidden, currencySymbol)}
              </p>
              <button
                type="button"
                onClick={() => setHidden((value) => !value)}
                className="pressable mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/80 hover:text-white"
                aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
                data-testid="button-toggle-balance"
              >
                {hidden ? (
                  <Eye size={14} stroke="white" strokeWidth={1.8} fill="none" className="stroke-white" />
                ) : (
                  <EyeOff size={14} stroke="white" strokeWidth={1.8} fill="none" className="stroke-white" />
                )}{' '}
                <span>{hidden ? 'Show' : 'Hide'}</span>
              </button>
            </div>
          </div>
        </div>
        <div className="mt-1 flex flex-col items-center justify-center text-center">
          <p className="text-xl font-semibold tracking-[-0.045em]" data-testid="text-greeting">
            {greeting}
          </p>
          <div className="mt-2 text-sm text-white/52">
            <span>
              You spent {formatPaise(spent, hidden, currencySymbol)} {dayLabel.toLowerCase()}
              {budgetExceeded ? ' · over budget' : '.'}
            </span>
          </div>
        </div>
        <div className="trapezium-info-frame mx-auto mt-6 grid max-w-[390px] grid-cols-3 px-4 py-4 text-center text-xs">
          <div className="border-r border-white/10 pr-4">
            <p className="text-white/52">Budget</p>
            <p className="mt-1 font-semibold text-white">
              {formatPaise(budgetPaise, hidden, currencySymbol)}
            </p>
          </div>
          <div className="border-r border-white/10 px-3">
            <p className="text-white/52">Remaining</p>
            <p className="mt-1 font-semibold text-white">
              {formatPaise(remaining, hidden, currencySymbol)}
            </p>
          </div>
          <div className="pl-3">
            <p className="text-white/52">Total</p>
            <p className="mt-1 font-semibold text-white">
              {formatPaise(dayTotal, hidden, currencySymbol)}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
