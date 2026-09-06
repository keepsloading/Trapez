import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatMoney, mockEntries } from '@/lib/mock-data';

export default function Home() {
  const [hidden, setHidden] = useState(false);
  const [discActive, setDiscActive] = useState(false);
  const [dayOffset, setDayOffset] = useState(0);
  const [budget, setBudget] = useState(() => Number(localStorage.getItem('sorts-me-budget') ?? 80));
  const todayEntries = useMemo(() => mockEntries.filter((entry) => entry.date === '2026-09-06' && entry.kind === 'spent'), []);
  const spent = todayEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const remaining = Math.max(budget - spent, 0);
  const progress = Math.min(spent / budget, 1);
  const circumference = 2 * Math.PI * 112;
  const dashOffset = circumference * (1 - progress);
  const label = dayOffset === 0 ? 'Today' : 'Yesterday';

  return (
    <div className="pb-4">
      <div className="mt-1 flex items-center justify-center gap-5">
          <button type="button" onClick={() => setDayOffset(Math.max(-1, dayOffset - 1))} className="pressable grid size-8 place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white" aria-label="Previous day" data-testid="button-previous-day">
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-[92px] text-center text-sm font-semibold" data-testid="text-selected-day">{label}</span>
          <button type="button" onClick={() => setDayOffset(Math.min(0, dayOffset + 1))} className="pressable grid size-8 place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white" aria-label="Next day" data-testid="button-next-day">
            <ChevronRight size={18} />
          </button>
      </div>

      <section className="reveal relative mt-5" aria-labelledby="spending-heading">
        <div className="relative mx-auto flex max-w-[390px] items-center justify-center">
          <div
            className={`spending-disc relative size-[258px] cursor-pointer rounded-full sm:size-[290px] ${discActive ? 'spending-disc-active' : ''}`}
            role="button"
            tabIndex={0}
            aria-label="View spent and remaining balance"
            onPointerEnter={() => setDiscActive(true)}
            onPointerLeave={() => setDiscActive(false)}
            onClick={() => setDiscActive((value) => !value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setDiscActive((value) => !value);
              }
            }}
          >
            <svg viewBox="0 0 260 260" className="size-full -rotate-90" aria-hidden="true">
              <circle cx="130" cy="130" r="112" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="13" />
              <circle cx="130" cy="130" r="112" fill="none" stroke="white" strokeWidth="13" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={dashOffset} className="transition-[stroke-dashoffset] duration-700 ease-out" />
              <polygon points="130,64 187,97 187,163 130,196 73,163 73,97" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" strokeLinejoin="round" transform="rotate(90 130 130)" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <p id="spending-heading" className="text-xs text-white/55">Spent today</p>
              <p className="mt-2 text-3xl font-semibold tracking-[-0.07em]">{formatMoney(spent, hidden)}</p>
              <button type="button" onClick={(event) => { event.stopPropagation(); setHidden((value) => !value); }} className="pressable mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/58 hover:text-white" aria-label={hidden ? 'Show amounts' : 'Hide amounts'} data-testid="button-toggle-balance">
                {hidden ? <Eye size={13} /> : <EyeOff size={13} />} {hidden ? 'Show' : 'Hide'}
              </button>
              <p className={`disc-detail mt-2 text-[10px] text-white/55 ${discActive ? 'disc-detail-visible' : ''}`}>
                Remaining {formatMoney(remaining, hidden)}
              </p>
            </div>
          </div>
        </div>
        <div className="mt-1 text-center">
          <p className="text-xl font-semibold tracking-[-0.045em]">Morning, John</p>
          <p className="mt-2 text-sm text-white/52">You spent {formatMoney(spent, hidden)} today.</p>
        </div>
        <div className="mx-auto mt-6 flex max-w-[330px] items-center justify-between border-y border-white/12 py-3 text-xs text-white/42">
          <span>Remaining</span>
          <span className="font-semibold text-white">{formatMoney(remaining, hidden)}</span>
        </div>
      </section>
    </div>
  );
}