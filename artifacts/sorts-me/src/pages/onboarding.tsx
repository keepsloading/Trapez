import { ArrowLeft, Bell, Check, DollarSign, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'wouter';
import { bridge } from '@/engine/bridge';
import { numberToPaise, paiseToNumber } from '@/engine/types';

export default function Onboarding() {
  const [, setLocation] = useLocation();

  const [step, setStep] = useState<1 | 2 | 3>(() => {
    const s = new URLSearchParams(window.location.search).get('step');
    return s === '2' ? 2 : s === '3' ? 3 : 1;
  });
  const [name, setName] = useState('');
  const [balanceInput, setBalanceInput] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('₹');
  const [permissionGranted, setPermissionGranted] = useState(false);

  // Auto-detect permissions when returning to app from system settings
  useEffect(() => {
    const checkPermissions = async () => {
      try {
        const notif = await bridge.isNotificationPermissionGranted();
        setPermissionGranted(notif);
      } catch (err) {
        console.error('Error checking permissions:', err);
      }
    };

    checkPermissions();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkPermissions();
      }
    };

    window.addEventListener('focus', checkPermissions);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', checkPermissions);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Load saved progress (resumable onboarding)
  useEffect(() => {
    async function loadProgress() {
      try {
        const settings = await bridge.getSettings();
        const search = new URLSearchParams(window.location.search);
        const allowPreview = search.has('step') || search.has('preview') || search.has('reset');
        if (settings.onboardingCompleted && !allowPreview) {
          setLocation('/');
          return;
        }

        if (settings.name) setName(settings.name);
        if (settings.startingBalance !== undefined && settings.startingBalance > 0) {
          setBalanceInput(String(paiseToNumber(settings.startingBalance)));
        }
        const paramStep = new URLSearchParams(window.location.search).get('step');
        if (!paramStep && settings.onboardingStep && settings.onboardingStep <= 3) {
          setStep(settings.onboardingStep as 1 | 2 | 3);
        }
        setCurrencySymbol(settings.currency === 'USD' ? '$' : '₹');

        const hasPerm = await bridge.isNotificationPermissionGranted();
        setPermissionGranted(hasPerm);
      } catch (err) {
        console.error('Failed to load onboarding state:', err);
      }
    }

    loadProgress();
  }, [setLocation]);

  // Step 1: Submit Name
  const handleNameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    setName(cleanName);
    await bridge.updateSettings({ name: cleanName, onboardingStep: 2 });
    setStep(2);
  };

  // Step 2: Submit Starting Balance
  const handleBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanceInput.trim()) return;
    const num = parseFloat(balanceInput) || 0;
    const paise = numberToPaise(Math.max(num, 0));
    await bridge.updateSettings({ startingBalance: paise, onboardingStep: 3 });
    setStep(3);
  };

  // Step 3: Request Permission & Finish
  const handleRequestPermission = async () => {
    await bridge.requestNotificationPermission();
    setTimeout(async () => {
      const granted = await bridge.isNotificationPermissionGranted();
      setPermissionGranted(granted);
    }, 1200);
  };

  const handleFinish = async () => {
    if (!permissionGranted) {
      await handleRequestPermission();
      return;
    }
    await bridge.updateSettings({
      onboardingCompleted: true,
      onboardingStep: 4,
      notificationPermissionGranted: true,
      dndPermissionGranted: true,
    });
    window.dispatchEvent(new Event('sorts-me-update'));
    setLocation('/');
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
          <div className="h-8 w-16" />
        )}

        {/* Centered Step Indicator */}
        <div className="flex items-center gap-1.5">
          <div className={`h-1 w-6 transition-all ${step >= 1 ? 'bg-white' : 'bg-white/20'}`} />
          <div className={`h-1 w-6 transition-all ${step >= 2 ? 'bg-white' : 'bg-white/20'}`} />
          <div className={`h-1 w-6 transition-all ${step >= 3 ? 'bg-white' : 'bg-white/20'}`} />
        </div>

        <div className="h-8 w-16" />
      </div>

      {/* Main Centered Experience */}
      <div className="my-auto w-full max-w-[390px] mx-auto py-4">
        {/* STEP 1: Your Name */}
        {step === 1 && (
          <form onSubmit={handleNameSubmit} className="space-y-6">
            <div className="trapezium-action-frame px-8 py-7 text-center space-y-6">
              <div>
                <div className="mb-2 flex items-center justify-center gap-2">
                  <User size={15} className="text-white/60" />
                  <label htmlFor="input-onboarding-name" className="text-xs font-semibold text-white/90">
                    Your Name
                  </label>
                </div>
                <p className="mb-4 text-[11px] text-white/45">What should we call you?</p>
                <div className="mx-auto max-w-[240px]">
                  <input
                    id="input-onboarding-name"
                    type="text"
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full border-b border-white/20 bg-transparent py-1.5 text-center text-sm font-semibold text-white outline-none transition-colors focus:border-white"
                    placeholder=""
                    data-testid="input-onboarding-name"
                    autoComplete="name"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={!name.trim()}
                className={`trapezium-action w-full py-2.5 text-xs font-semibold transition-all ${
                  name.trim()
                    ? 'pressable bg-white text-[#00011B] hover:bg-white/90'
                    : 'border border-white/14 bg-transparent text-white/35 cursor-not-allowed'
                }`}
                data-testid="button-onboarding-next-1"
              >
                Continue
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Total Balance */}
        {step === 2 && (
          <form onSubmit={handleBalanceSubmit} className="space-y-6">
            <div className="trapezium-action-frame px-8 py-7 text-center space-y-6">
              <div>
                <div className="mb-2 flex items-center justify-center gap-2">
                  <DollarSign size={15} className="text-white/60" />
                  <label htmlFor="input-onboarding-balance" className="text-xs font-semibold text-white/90">
                    Total Balance
                  </label>
                </div>
                <p className="mb-4 text-[11px] text-white/45">How much money you have right now.</p>
                <div className="mx-auto flex max-w-[240px] items-center justify-center border-b border-white/20 transition-colors focus-within:border-white">
                  <span className="text-sm font-semibold text-white/50">{currencySymbol}</span>
                  <input
                    id="input-onboarding-balance"
                    type="number"
                    step="0.01"
                    min="0"
                    autoFocus
                    value={balanceInput}
                    onChange={(e) => setBalanceInput(e.target.value)}
                    className="w-24 bg-transparent py-1.5 pl-1 text-center text-sm font-semibold text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    placeholder=""
                    data-testid="input-onboarding-balance"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={!balanceInput.trim()}
                className={`trapezium-action w-full py-2.5 text-xs font-semibold transition-all ${
                  balanceInput.trim()
                    ? 'pressable bg-white text-[#00011B] hover:bg-white/90'
                    : 'border border-white/14 bg-transparent text-white/35 cursor-not-allowed'
                }`}
                data-testid="button-onboarding-next-2"
              >
                Continue
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Notification Access */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="trapezium-action-frame px-8 py-6 text-center space-y-4">
              <div>
                <div className="mb-1 flex items-center justify-center gap-2">
                  <Bell size={15} className="text-white/60" />
                  <span className="text-xs font-semibold text-white/90">
                    Notification Access
                  </span>
                </div>
                <p className="mb-4 text-[11px] text-white/45">
                  Tracks your spending automatically from payment alerts. Works seamlessly even during Do Not Disturb mode.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    if (permissionGranted) return;
                    await handleRequestPermission();
                  }}
                  className={`pressable trapezium-action flex w-full items-center justify-center gap-2 py-2.5 text-xs font-semibold transition-all ${
                    permissionGranted
                      ? 'border border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
                      : 'border border-white/20 bg-transparent text-white/90 hover:border-white hover:text-white'
                  }`}
                  data-testid="button-request-permission"
                >
                  {permissionGranted ? (
                    <>
                      <Check size={14} className="text-emerald-400" />
                      <span>Access Granted</span>
                    </>
                  ) : (
                    <>
                      <Bell size={14} />
                      <span>Enable Access</span>
                    </>
                  )}
                </button>
              </div>

              <div className="pt-2 border-t border-white/10">
                <p className="text-[10px] text-emerald-400 font-medium">
                  ✓ 100% on-device. Zero financial data ever leaves your device.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleFinish}
                disabled={!permissionGranted}
                className={`trapezium-action w-full py-2.5 text-xs font-semibold transition-all ${
                  permissionGranted
                    ? 'pressable bg-white text-[#00011B] hover:bg-white/90'
                    : 'border border-white/14 bg-transparent text-white/35 cursor-not-allowed'
                }`}
                data-testid="button-onboarding-finish"
              >
                Get Started
              </button>
              {!permissionGranted && (
                <p className="mt-2 text-center text-[10px] text-white/40">
                  Please tap &quot;Enable Access&quot; above to complete setup
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom spacer balancing top navigation */}
      <div className="h-8" aria-hidden="true" />
    </div>
  );
}
