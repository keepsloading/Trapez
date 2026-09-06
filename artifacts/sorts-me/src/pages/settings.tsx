import { Check, ChevronRight, Eye, Fingerprint, Moon, Save, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';

type ToggleProps = {
  label: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testId: string;
  icon: typeof Eye;
};

function ToggleRow({ label, description, value, onChange, testId, icon: Icon }: ToggleProps) {
  return (
    <div className="flex items-center gap-4 py-4">
      <div className="grid size-10 shrink-0 place-items-center rounded-[14px] border border-white/10 bg-white/[0.06]">
        <Icon size={17} strokeWidth={1.7} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{label}</p>
        <p className="mt-1 text-xs leading-5 text-white/42">{description}</p>
      </div>
      <button type="button" role="switch" aria-checked={value} aria-label={label} onClick={() => onChange(!value)} className={`pressable relative h-7 w-12 shrink-0 rounded-full border border-white/20 ${value ? 'bg-white' : 'bg-white/[0.08]'}`} data-testid={testId}>
        <span className={`absolute top-1 size-5 rounded-full transition-transform duration-200 ${value ? 'translate-x-6 bg-[#00011B]' : 'translate-x-1 bg-white/55'}`} />
      </button>
    </div>
  );
}

export default function Settings() {
  const [budget, setBudget] = useState(() => localStorage.getItem('sorts-me-budget') ?? '80');
  const [saved, setSaved] = useState(false);
  const [hideByDefault, setHideByDefault] = useState(false);
  const [weeklySummary, setWeeklySummary] = useState(true);
  const [haptics, setHaptics] = useState(true);

  useEffect(() => {
    setHideByDefault(localStorage.getItem('sorts-me-hide') === 'true');
  }, []);

  const saveBudget = (event: React.FormEvent) => {
    event.preventDefault();
    const next = Math.max(1, Number(budget) || 80);
    setBudget(String(next));
    localStorage.setItem('sorts-me-budget', String(next));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2400);
  };

  const updateHide = (value: boolean) => {
    setHideByDefault(value);
    localStorage.setItem('sorts-me-hide', String(value));
  };

  return (
    <div>
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/42">Make it yours</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.065em] sm:text-[42px]">Settings</h1>
        <p className="mt-2 text-sm text-white/52">A few gentle controls for your daily check-in.</p>
      </header>

      <section className="reveal reveal-delay-1 mt-9" aria-labelledby="budget-heading">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/38">Everyday baseline</p>
            <h2 id="budget-heading" className="mt-2 text-xl font-semibold tracking-[-0.045em]">Daily budget</h2>
          </div>
          <SlidersHorizontal size={19} className="text-white/42" />
        </div>
        <form onSubmit={saveBudget} className="mt-4 rounded-[24px] border border-white/10 bg-white/[0.035] p-4">
          <label htmlFor="daily-budget" className="text-xs text-white/45">How much would you like to have available each day?</label>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex flex-1 items-center rounded-2xl border border-white/15 bg-white/[0.05] px-4">
              <span className="text-lg text-white/50">$</span>
              <input id="daily-budget" type="number" min="1" step="1" value={budget} onChange={(event) => setBudget(event.target.value)} className="w-full bg-transparent px-2 py-3 text-xl font-semibold outline-none" aria-label="Daily budget amount" data-testid="input-daily-budget" />
            </div>
            <button type="submit" className="pressable grid size-12 place-items-center rounded-2xl bg-white text-[#00011B]" aria-label="Save daily budget" data-testid="button-save-budget">
              {saved ? <Check size={18} /> : <Save size={18} />}
            </button>
          </div>
          <p className="mt-3 text-xs text-white/38">{saved ? 'Your new baseline is in place.' : 'You can always change this later.'}</p>
        </form>
      </section>

      <section className="reveal reveal-delay-2 mt-9" aria-labelledby="preferences-heading">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/38">The small stuff</p>
            <h2 id="preferences-heading" className="mt-2 text-xl font-semibold tracking-[-0.045em]">Preferences</h2>
          </div>
          <Sparkles size={19} className="text-white/42" />
        </div>
        <div className="mt-4 divide-y divide-white/10 rounded-[24px] border border-white/10 bg-white/[0.035] px-4">
          <ToggleRow label="Keep amounts private" description="Start each visit with balances tucked away." value={hideByDefault} onChange={updateHide} testId="switch-hide-amounts" icon={Eye} />
          <ToggleRow label="Weekly reflection" description="A quiet nudge to look back each Sunday." value={weeklySummary} onChange={setWeeklySummary} testId="switch-weekly-summary" icon={Moon} />
          <ToggleRow label="Soft feedback" description="Use a small vibration when recording a moment." value={haptics} onChange={setHaptics} testId="switch-haptics" icon={Fingerprint} />
        </div>
      </section>

      <section className="reveal reveal-delay-3 mt-9" aria-labelledby="about-heading">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/38">A little more</p>
        <div className="mt-4 divide-y divide-white/10 rounded-[24px] border border-white/10 bg-white/[0.035] px-4">
          <button type="button" onClick={() => window.alert('Sorts Me keeps this demo entirely on your device.')} className="pressable flex w-full items-center gap-3 py-4 text-left" data-testid="button-about">
            <span className="grid size-10 place-items-center rounded-[14px] border border-white/10 bg-white/[0.06] text-xs font-bold">SM</span>
            <span className="flex-1"><span id="about-heading" className="block text-sm font-semibold">About Sorts Me</span><span className="mt-1 block text-xs text-white/42">Personal, private, uncomplicated.</span></span>
            <ChevronRight size={17} className="text-white/38" />
          </button>
        </div>
      </section>
    </div>
  );
}