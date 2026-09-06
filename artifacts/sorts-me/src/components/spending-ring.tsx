import { Eye, EyeOff } from 'lucide-react';
import { formatMoney } from '@/lib/mock-data';

type SpendingRingProps = {
  spent: number;
  budget: number;
  hidden: boolean;
  onToggle: () => void;
};

export function SpendingRing({ spent, budget, hidden, onToggle }: SpendingRingProps) {
  const remaining = Math.max(budget - spent, 0);
  const progress = Math.min(spent / budget, 1);
  const circumference = 2 * Math.PI * 118;
  const dashOffset = circumference * (1 - progress);

  return (
    <section className="glass relative mx-auto mt-8 max-w-[510px] overflow-hidden rounded-[32px] p-5 sm:p-8" data-testid="card-daily-summary">
      <div className="absolute -right-16 -top-20 size-52 rounded-full border border-white/[0.05]" />
      <div className="absolute -bottom-24 -left-10 size-48 rounded-full border border-white/[0.04]" />
      <div className="relative flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/42">Daily budget</p>
          <p className="mt-2 text-sm text-white/62">{hidden ? 'Amount hidden' : `${formatMoney(budget)} to work with`}</p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="pressable grid size-10 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-white"
          aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
          data-testid="button-toggle-balance"
        >
          {hidden ? <Eye size={17} /> : <EyeOff size={17} />}
        </button>
      </div>
      <div className="relative mx-auto mt-4 aspect-square max-w-[320px]">
        <svg viewBox="0 0 280 280" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="140" cy="140" r="118" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="14" />
          <circle
            cx="140"
            cy="140"
            r="118"
            fill="none"
            stroke="white"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="text-[11px] uppercase tracking-[0.16em] text-white/42">Left today</p>
          <p className="mt-2 text-4xl font-semibold tracking-[-0.07em] sm:text-5xl" data-testid="text-remaining">
            {formatMoney(remaining, hidden)}
          </p>
          <p className="mt-2 text-xs text-white/42">{hidden ? 'Tap the eye to reveal' : `${Math.round(progress * 100)}% of budget used`}</p>
        </div>
      </div>
      <div className="relative mt-1 flex items-center justify-between border-t border-white/10 pt-4 text-sm">
        <span className="text-white/48">Spent so far</span>
        <span className="font-semibold" data-testid="text-spent-today">{formatMoney(spent, hidden)}</span>
      </div>
    </section>
  );
}