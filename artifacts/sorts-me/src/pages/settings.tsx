import { Check, Eye, EyeOff, Save } from 'lucide-react';
import { useEffect, useState } from 'react';

type SettingRowProps = {
  label: string;
  detail: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testId: string;
};

function SettingRow({ label, detail, value, onChange, testId }: SettingRowProps) {
  return (
    <div className="flex items-center gap-4 border-b border-white/12 py-4 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-1 text-xs text-white/45">{detail}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={label}
        onClick={() => onChange(!value)}
        className="pressable text-white/75"
        data-testid={testId}
      >
        {value ? <Eye size={19} strokeWidth={1.5} /> : <EyeOff size={19} strokeWidth={1.5} />}
      </button>
    </div>
  );
}

export default function Settings() {
  const [budget, setBudget] = useState(() => localStorage.getItem('sorts-me-budget') ?? '80');
  const [saved, setSaved] = useState(false);
  const [hideByDefault, setHideByDefault] = useState(false);
  const [weeklySummary, setWeeklySummary] = useState(true);

  useEffect(() => {
    setHideByDefault(localStorage.getItem('sorts-me-hide') === 'true');
  }, []);

  const saveBudget = (event: React.FormEvent) => {
    event.preventDefault();
    const next = Math.max(1, Number(budget) || 80);
    setBudget(String(next));
    localStorage.setItem('sorts-me-budget', String(next));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  const updateHide = (value: boolean) => {
    setHideByDefault(value);
    localStorage.setItem('sorts-me-hide', String(value));
  };

  return (
    <div className="pb-3">
      <p className="text-center text-xs text-white/45">Keep Sorts Me simple.</p>

      <form onSubmit={saveBudget} className="mt-8 border-y border-white/15" aria-labelledby="budget-label">
        <div className="flex items-center gap-4 py-4">
          <div className="min-w-0 flex-1">
            <p id="budget-label" className="text-sm font-medium">Daily budget</p>
            <p className="mt-1 text-xs text-white/45">The amount shown on Home.</p>
          </div>
          <div className="flex items-center border-b border-white/45">
            <span className="text-sm text-white/50">$</span>
            <input
              id="daily-budget"
              type="number"
              min="1"
              step="1"
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
              className="w-16 bg-transparent px-1 py-1 text-right text-sm font-semibold outline-none"
              aria-label="Daily budget amount"
              data-testid="input-daily-budget"
            />
          </div>
          <button type="submit" className="pressable text-white/75" aria-label="Save daily budget" data-testid="button-save-budget">
            {saved ? <Check size={18} /> : <Save size={18} />}
          </button>
        </div>
      </form>

      <div className="mt-8 border-y border-white/15">
        <SettingRow
          label="Show amounts"
          detail="Choose whether balances start visible."
          value={!hideByDefault}
          onChange={(value) => updateHide(!value)}
          testId="switch-hide-amounts"
        />
        <SettingRow
          label="Weekly summary"
          detail="Keep a small record of your week."
          value={weeklySummary}
          onChange={setWeeklySummary}
          testId="switch-weekly-summary"
        />
      </div>
    </div>
  );
}