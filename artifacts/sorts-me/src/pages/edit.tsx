import { Check, User, DollarSign, ArrowLeft, Receipt } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { bridge } from '@/engine/bridge';
import { getCurrencySymbol } from '@/engine/currency';
import { paiseToNumber, numberToPaise } from '@/engine/types';

export default function Edit() {
  const [, setLocation] = useLocation();

  const [savedUserName, setSavedUserName] = useState('John');
  const [savedTotalAmount, setSavedTotalAmount] = useState('650');
  const [savedBudget, setSavedBudget] = useState('80');
  const [savedSpentToday, setSavedSpentToday] = useState('0');
  const [currencySymbol, setCurrencySymbol] = useState('₹');

  const [incomeExpenseDiff, setIncomeExpenseDiff] = useState(0);

  const [userName, setUserName] = useState(savedUserName);
  const [totalAmount, setTotalAmount] = useState(savedTotalAmount);
  const [budget, setBudget] = useState(savedBudget);
  const [spentToday, setSpentToday] = useState(savedSpentToday);

  const [saved, setSaved] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const budgetInputRef = useRef<HTMLInputElement>(null);
  const spentInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    try {
      const [settings, balanceSummary, todaySummary] = await Promise.all([
        bridge.getSettings(),
        bridge.getBalanceSummary(),
        bridge.getTodaySummary(),
      ]);

      const nameVal = settings.name || 'John';
      const balanceVal = String(paiseToNumber(balanceSummary.currentBalancePaise));
      const budgetVal = String(paiseToNumber(settings.dailyBudget ?? 8000));
      const spentVal = String(
        settings.spentTodayOverride !== undefined
          ? paiseToNumber(settings.spentTodayOverride)
          : paiseToNumber(todaySummary.spentPaise)
      );

      setSavedUserName(nameVal);
      setSavedTotalAmount(balanceVal);
      setSavedBudget(budgetVal);
      setSavedSpentToday(spentVal);
      setCurrencySymbol(getCurrencySymbol(settings.currency));

      // Net diff = totalIncomePaise - totalExpensePaise
      setIncomeExpenseDiff(balanceSummary.totalIncomePaise - balanceSummary.totalExpensePaise);

      setUserName(nameVal);
      setTotalAmount(balanceVal);
      setBudget(budgetVal);
      setSpentToday(spentVal);
    } catch (err) {
      console.error('Failed to load settings in Edit:', err);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Auto-focus based on search param ?focus=name or ?focus=amount or ?focus=budget or ?focus=spent
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const focusTarget = params.get('focus');
    if (focusTarget === 'name') {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    } else if (focusTarget === 'amount') {
      amountInputRef.current?.focus();
      amountInputRef.current?.select();
    } else if (focusTarget === 'budget') {
      budgetInputRef.current?.focus();
      budgetInputRef.current?.select();
    } else if (focusTarget === 'spent') {
      spentInputRef.current?.focus();
      spentInputRef.current?.select();
    }
  }, []);

  const hasChanges =
    userName.trim() !== savedUserName ||
    totalAmount.trim() !== savedTotalAmount ||
    budget.trim() !== savedBudget ||
    spentToday.trim() !== savedSpentToday;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!hasChanges) return;

    const cleanName = userName.trim() || 'John';
    const amountNum = Math.max(parseFloat(totalAmount) || 0, 0);
    const budgetNum = Math.max(parseFloat(budget) || 0, 0);
    const spentNum = Math.max(parseFloat(spentToday) || 0, 0);

    const targetTotalPaise = numberToPaise(amountNum);
    const budgetPaise = numberToPaise(budgetNum);
    const spentPaise = numberToPaise(spentNum);

    // Ensure startingBalance aligns with the entered target total:
    // targetTotal = startingBalance + incomeExpenseDiff => startingBalance = targetTotal - incomeExpenseDiff
    const adjustedStartingBalance = Math.max(targetTotalPaise - incomeExpenseDiff, 0);

    await bridge.updateSettings({
      name: cleanName,
      startingBalance: adjustedStartingBalance,
      dailyBudget: budgetPaise,
      spentTodayOverride: spentPaise,
    });

    setSavedUserName(cleanName);
    setSavedTotalAmount(String(amountNum));
    setSavedBudget(String(budgetNum));
    setSavedSpentToday(String(spentNum));

    // Notify other views
    window.dispatchEvent(new Event('sorts-me-update'));

    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  };

  return (
    <div className="pb-8">
      {/* Navigation */}
      <div className="mt-1 flex items-center justify-between">
        <Link
          href="/"
          className="pressable trapezium-action inline-flex items-center gap-1.5 border border-white/14 px-3.5 py-2 text-xs font-semibold text-white/70 hover:text-white"
          data-testid="link-back-home"
        >
          <ArrowLeft size={14} />
          <span>Home</span>
        </Link>
      </div>

      <form onSubmit={handleSave} className="mt-6 space-y-6">
        {/* Actionable Settings Container - Upright Trapezium (⌂) */}
        <div className="trapezium-action-frame px-8 py-7 space-y-6">
          {/* Your Name */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <User size={15} className="text-white/60" />
              <label htmlFor="input-username" className="text-xs font-semibold text-white/90">
                Your Name
              </label>
            </div>
            <p className="mb-3 text-[11px] text-white/45">What should we call you?</p>
            <input
              ref={nameInputRef}
              id="input-username"
              type="text"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="w-full border-b border-white/20 bg-transparent py-1.5 text-sm font-semibold text-white outline-none transition-colors focus:border-white"
              placeholder="John"
              data-testid="input-edit-username"
              autoComplete="name"
            />
          </div>

          {/* Total Balance */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <DollarSign size={15} className="text-white/60" />
              <label htmlFor="input-total-amount" className="text-xs font-semibold text-white/90">
                Total Balance
              </label>
            </div>
            <p className="mb-3 text-[11px] text-white/45">How much money you have right now.</p>
            <div className="flex items-center border-b border-white/20 transition-colors focus-within:border-white">
              <span className="pr-1 text-sm font-semibold text-white/50">{currencySymbol}</span>
              <input
                ref={amountInputRef}
                id="input-total-amount"
                type="number"
                step="0.01"
                min="0"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="w-full bg-transparent py-1.5 text-sm font-semibold text-white outline-none"
                placeholder="1200"
                data-testid="input-edit-total-amount"
              />
            </div>
          </div>

          {/* Daily Budget */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <DollarSign size={15} className="text-white/60" />
              <label htmlFor="input-daily-budget" className="text-xs font-semibold text-white/90">
                Daily Budget
              </label>
            </div>
            <p className="mb-3 text-[11px] text-white/45">How much you want to spend each day.</p>
            <div className="flex items-center border-b border-white/20 transition-colors focus-within:border-white">
              <span className="pr-1 text-sm font-semibold text-white/50">{currencySymbol}</span>
              <input
                ref={budgetInputRef}
                id="input-daily-budget"
                type="number"
                step="0.01"
                min="0"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full bg-transparent py-1.5 text-sm font-semibold text-white outline-none"
                placeholder="100"
                data-testid="input-edit-budget"
              />
            </div>
          </div>

          {/* Spent Today */}
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Receipt size={15} className="text-white/60" />
              <label htmlFor="input-spent-today" className="text-xs font-semibold text-white/90">
                Spent Today
              </label>
            </div>
            <p className="mb-3 text-[11px] text-white/45">How much you have already spent today.</p>
            <div className="flex items-center border-b border-white/20 transition-colors focus-within:border-white">
              <span className="pr-1 text-sm font-semibold text-white/50">{currencySymbol}</span>
              <input
                ref={spentInputRef}
                id="input-spent-today"
                type="number"
                step="0.01"
                min="0"
                value={spentToday}
                onChange={(e) => setSpentToday(e.target.value)}
                className="w-full bg-transparent py-1.5 text-sm font-semibold text-white outline-none"
                placeholder="56.45"
                data-testid="input-edit-spent-today"
              />
            </div>
          </div>
        </div>

        {/* Action Button - Upright Trapezium */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={!hasChanges && !saved}
            className={`trapezium-action w-full py-2.5 text-xs font-semibold transition-all ${
              saved
                ? 'bg-white text-[#00011B]'
                : hasChanges
                  ? 'pressable bg-white text-[#00011B] hover:bg-white/90'
                  : 'border border-white/14 bg-transparent text-white/35 cursor-not-allowed'
            }`}
            data-testid="button-save-settings"
          >
            {saved ? (
              <>
                <Check size={14} className="inline mr-1.5" />
                Saved!
              </>
            ) : (
              'Save Changes'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
