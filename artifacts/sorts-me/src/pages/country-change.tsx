import { ArrowLeft, ArrowRight, Check, DollarSign, Globe } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { bridge } from '@/engine/bridge';
import { COUNTRY_DATA, type CountryInfo, detectLocalCountry } from '@/engine/country-detector';
import { convertCurrency, getCurrencySymbol } from '@/engine/currency';
import { numberToPaise, paiseToNumber, type Currency } from '@/engine/types';

export default function CountryChange() {
  const [, setLocation] = useLocation();

  const [step, setStep] = useState<1 | 2 | 3>(() => {
    const s = new URLSearchParams(window.location.search).get('step');
    return s === '2' ? 2 : s === '3' ? 3 : 1;
  });

  const [currentCurrency, setCurrentCurrency] = useState<Currency>('INR');
  const [currentBalance, setCurrentBalance] = useState<number>(650);
  const [currentBudget, setCurrentBudget] = useState<number>(80);
  const [detectedCountry, setDetectedCountry] = useState<CountryInfo>(COUNTRY_DATA.US);

  const [newBalanceInput, setNewBalanceInput] = useState('');
  const [newBudgetInput, setNewBudgetInput] = useState('');
  const [useSameBalance, setUseSameBalance] = useState(false);
  const [useSameBudget, setUseSameBudget] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [settings, balanceSummary] = await Promise.all([
          bridge.getSettings(),
          bridge.getBalanceSummary(),
        ]);

        const cur = settings.currency || 'INR';
        setCurrentCurrency(cur);
        setCurrentBalance(paiseToNumber(balanceSummary.currentBalancePaise));
        setCurrentBudget(paiseToNumber(settings.dailyBudget ?? 8000));

        // Check search params or local detection
        const urlParams = new URLSearchParams(window.location.search);
        const codeParam = urlParams.get('country')?.toUpperCase();
        if (codeParam && COUNTRY_DATA[codeParam]) {
          setDetectedCountry(COUNTRY_DATA[codeParam]);
        } else {
          // If local currency matches setting, simulate US for the user's reference
          const detected = detectLocalCountry();
          if (detected.currency === cur) {
            setDetectedCountry(cur === 'USD' ? COUNTRY_DATA.IN : COUNTRY_DATA.US);
          } else {
            setDetectedCountry(detected);
          }
        }
      } catch (err) {
        console.error('Failed to load country change settings:', err);
      }
    }

    load();
  }, []);

  const currentSymbol = getCurrencySymbol(currentCurrency);

  // Accurate converted balance and budget
  const convertedBalancePaise = useMemo(() => {
    return convertCurrency(numberToPaise(currentBalance), currentCurrency, detectedCountry.currency);
  }, [currentBalance, currentCurrency, detectedCountry.currency]);

  const convertedBalanceNum = paiseToNumber(convertedBalancePaise);

  const convertedBudgetPaise = useMemo(() => {
    return convertCurrency(numberToPaise(currentBudget), currentCurrency, detectedCountry.currency);
  }, [currentBudget, currentCurrency, detectedCountry.currency]);

  const convertedBudgetNum = paiseToNumber(convertedBudgetPaise);

  // Step 1: Switch Currency -> Go to Step 2
  const handleStep1Confirm = () => {
    setStep(2);
  };

  // Step 1: Keep Current -> Exit
  const handleKeepCurrent = () => {
    sessionStorage.setItem('sorts_me_dismissed_country_change', 'true');
    setLocation('/');
  };

  // Step 2: Confirm Balance (New or Same)
  const handleStep2WithNewBalance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBalanceInput.trim()) return;
    setUseSameBalance(false);
    setStep(3);
  };

  const handleStep2KeepSame = () => {
    setUseSameBalance(true);
    setStep(3);
  };

  // Step 3: Confirm Budget (New or Same) & Finish
  const handleFinish = async (keepSameBudgetChoice: boolean) => {
    try {
      const updates: Record<string, any> = {
        currency: detectedCountry.currency,
        countryCode: detectedCountry.countryCode,
      };

      // Starting Balance update: custom input OR converted equivalent
      if (useSameBalance) {
        updates.startingBalance = convertedBalancePaise;
      } else if (newBalanceInput.trim()) {
        const val = Math.max(parseFloat(newBalanceInput) || 0, 0);
        updates.startingBalance = numberToPaise(val);
      }

      // Daily Budget update: custom input OR converted equivalent
      if (keepSameBudgetChoice) {
        updates.dailyBudget = convertedBudgetPaise;
      } else if (newBudgetInput.trim()) {
        const val = Math.max(parseFloat(newBudgetInput) || 0, 0);
        updates.dailyBudget = numberToPaise(val);
      }

      await bridge.updateSettings(updates);
      sessionStorage.setItem('sorts_me_dismissed_country_change', 'true');
      window.dispatchEvent(new Event('sorts-me-update'));
      setLocation('/');
    } catch (err) {
      console.error('Failed to apply country change settings:', err);
    }
  };

  return (
    <div className="flex min-h-full flex-1 flex-col justify-between py-2">
      {/* Navigation & Progress */}
      <div className="flex items-center justify-between">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s - 1) as 1 | 2)}
            className="pressable trapezium-action inline-flex items-center gap-1.5 border border-white/14 px-3.5 py-2 text-xs font-semibold text-white/70 hover:text-white"
            aria-label="Back"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleKeepCurrent}
            className="pressable trapezium-action inline-flex items-center gap-1.5 border border-white/14 px-3.5 py-2 text-xs font-semibold text-white/70 hover:text-white"
            aria-label="Home"
          >
            <ArrowLeft size={14} />
            <span>Home</span>
          </button>
        )}

        {/* 3 Step Indicator */}
        <div className="flex items-center gap-1.5">
          <div className={`h-1 w-6 transition-all ${step >= 1 ? 'bg-white' : 'bg-white/20'}`} />
          <div className={`h-1 w-6 transition-all ${step >= 2 ? 'bg-white' : 'bg-white/20'}`} />
          <div className={`h-1 w-6 transition-all ${step >= 3 ? 'bg-white' : 'bg-white/20'}`} />
        </div>

        <div className="h-8 w-16" />
      </div>

      {/* Main Centered Experience (Onboarding Style) */}
      <div className="my-auto w-full max-w-[390px] mx-auto py-4">
        {/* STEP 1: Country Change Detected */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="trapezium-action-frame px-8 py-7 text-center space-y-6">
              <div>
                <div className="mb-2 flex items-center justify-center gap-2">
                  <Globe size={15} className="text-white/60" />
                  <span className="text-xs font-semibold text-white/90">
                    Country change detected
                  </span>
                </div>
                <p className="mb-4 text-[11px] text-white/45">
                  Detected from your local region & time.
                </p>

                {/* Currency Transition */}
                <div className="mx-auto flex max-w-[240px] items-center justify-center gap-3 border-b border-white/20 py-2.5">
                  <span className="text-xs font-semibold text-white/50">
                    {currentSymbol} {currentCurrency}
                  </span>
                  <ArrowRight size={13} className="text-white/30" />
                  <span className="text-sm font-semibold text-white">
                    {detectedCountry.currencySymbol} {detectedCountry.currency}
                  </span>
                </div>

                <p className="mt-4 text-[11px] text-white/60 font-medium">
                  Update currency to {detectedCountry.currencySymbol} ({detectedCountry.countryName})?
                </p>
                <p className="mt-1 text-[10px] text-white/35">
                  Past transactions stay in {currentSymbol} ({currentCurrency}).
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={handleStep1Confirm}
                className="pressable trapezium-action flex w-full items-center justify-center gap-1.5 bg-white py-2.5 text-xs font-semibold text-[#00011B] hover:bg-white/90"
                data-testid="button-switch-currency"
              >
                <Check size={14} />
                <span>Switch Currency to {detectedCountry.currencySymbol}</span>
              </button>

              <button
                type="button"
                onClick={handleKeepCurrent}
                className="pressable trapezium-action flex w-full items-center justify-center border border-white/14 bg-transparent py-2.5 text-xs font-semibold text-white/60 hover:text-white"
                data-testid="button-keep-currency"
              >
                <span>Keep Current ({currentSymbol})</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: New Balance or Same */}
        {step === 2 && (
          <form onSubmit={handleStep2WithNewBalance} className="space-y-6">
            <div className="trapezium-action-frame px-8 py-7 text-center space-y-6">
              <div>
                <div className="mb-2 flex items-center justify-center gap-2">
                  <DollarSign size={15} className="text-white/60" />
                  <label htmlFor="input-new-balance" className="text-xs font-semibold text-white/90">
                    Total Balance
                  </label>
                </div>
                <p className="mb-4 text-[11px] text-white/45">
                  Enter new balance in {detectedCountry.currency} or keep converted.
                </p>

                <div className="mx-auto flex max-w-[240px] items-center justify-center border-b border-white/20 transition-colors focus-within:border-white">
                  <span className="text-sm font-semibold text-white/50">{detectedCountry.currencySymbol}</span>
                  <input
                    id="input-new-balance"
                    type="number"
                    step="0.01"
                    min="0"
                    autoFocus
                    value={newBalanceInput}
                    onChange={(e) => setNewBalanceInput(e.target.value)}
                    className="w-24 bg-transparent py-1.5 pl-1 text-center text-sm font-semibold text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    placeholder=""
                    data-testid="input-country-change-balance"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="submit"
                disabled={!newBalanceInput.trim()}
                className={`trapezium-action w-full py-2.5 text-xs font-semibold transition-all ${
                  newBalanceInput.trim()
                    ? 'pressable bg-white text-[#00011B] hover:bg-white/90'
                    : 'border border-white/14 bg-transparent text-white/35 cursor-not-allowed'
                }`}
                data-testid="button-confirm-new-balance"
              >
                {newBalanceInput.trim() ? `Continue with ${detectedCountry.currencySymbol}${newBalanceInput.trim()}` : 'Continue with new balance'}
              </button>

              <button
                type="button"
                onClick={handleStep2KeepSame}
                className="pressable trapezium-action flex w-full items-center justify-center border border-white/14 bg-transparent py-2.5 text-xs font-semibold text-white/70 hover:text-white"
                data-testid="button-keep-same-balance"
              >
                <span>Keep Converted Balance ({detectedCountry.currencySymbol}{convertedBalanceNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ≈ {currentSymbol}{currentBalance})</span>
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: New Budget or Same */}
        {step === 3 && (
          <div className="space-y-6">
            <div className="trapezium-action-frame px-8 py-7 text-center space-y-6">
              <div>
                <div className="mb-2 flex items-center justify-center gap-2">
                  <DollarSign size={15} className="text-white/60" />
                  <label htmlFor="input-new-budget" className="text-xs font-semibold text-white/90">
                    Daily Budget
                  </label>
                </div>
                <p className="mb-4 text-[11px] text-white/45">
                  Enter daily budget in {detectedCountry.currency} or keep converted.
                </p>

                <div className="mx-auto flex max-w-[240px] items-center justify-center border-b border-white/20 transition-colors focus-within:border-white">
                  <span className="text-sm font-semibold text-white/50">{detectedCountry.currencySymbol}</span>
                  <input
                    id="input-new-budget"
                    type="number"
                    step="0.01"
                    min="0"
                    autoFocus
                    value={newBudgetInput}
                    onChange={(e) => setNewBudgetInput(e.target.value)}
                    className="w-24 bg-transparent py-1.5 pl-1 text-center text-sm font-semibold text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    placeholder=""
                    data-testid="input-country-change-budget"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                disabled={!newBudgetInput.trim()}
                onClick={() => handleFinish(false)}
                className={`trapezium-action w-full py-2.5 text-xs font-semibold transition-all ${
                  newBudgetInput.trim()
                    ? 'pressable bg-white text-[#00011B] hover:bg-white/90'
                    : 'border border-white/14 bg-transparent text-white/35 cursor-not-allowed'
                }`}
                data-testid="button-finish-new-budget"
              >
                {newBudgetInput.trim() ? `Apply with ${detectedCountry.currencySymbol}${newBudgetInput.trim()} Budget` : 'Apply with new budget'}
              </button>

              <button
                type="button"
                onClick={() => handleFinish(true)}
                className="pressable trapezium-action flex w-full items-center justify-center border border-white/14 bg-transparent py-2.5 text-xs font-semibold text-white/70 hover:text-white"
                data-testid="button-keep-same-budget"
              >
                <span>Keep Converted Budget ({detectedCountry.currencySymbol}{convertedBudgetNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/day ≈ {currentSymbol}{currentBudget}/day)</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom spacer balancing top navigation */}
      <div className="h-8" aria-hidden="true" />
    </div>
  );
}
