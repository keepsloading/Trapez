import { Check, Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatMoney, formatDay, mockEntries, shortDay, type SpendingKind } from '@/lib/mock-data';

type FilterValue = 'all' | SpendingKind;

export default function History() {
  const [filter, setFilter] = useState<FilterValue>('all');
  const [query, setQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [exported, setExported] = useState(false);

  const filtered = useMemo(
    () => mockEntries.filter((entry) => (filter === 'all' || entry.kind === filter) && `${entry.title} ${entry.note}`.toLowerCase().includes(query.toLowerCase())),
    [filter, query],
  );
  const grouped = useMemo(() => filtered.reduce<Record<string, typeof filtered>>((groups, entry) => {
    (groups[entry.date] ??= []).push(entry);
    return groups;
  }, {}), [filtered]);
  const spent = filtered.filter((entry) => entry.kind === 'spent').reduce((sum, entry) => sum + entry.amount, 0);
  const earned = filtered.filter((entry) => entry.kind === 'earned').reduce((sum, entry) => sum + entry.amount, 0);

  const handleExport = () => {
    const csv = ['Date,Title,Type,Amount', ...filtered.map((entry) => `${entry.date},${entry.title},${entry.kind},${entry.amount.toFixed(2)}`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'sorts-me-history.csv';
    anchor.click();
    URL.revokeObjectURL(url);
    setExported(true);
    window.setTimeout(() => setExported(false), 2400);
  };

  return (
    <div className="pb-4">
      <header className="border-b border-white/12 pb-5 text-center">
        <h1 className="text-[22px] font-semibold tracking-[-0.05em]">History</h1>
      </header>

      <div className="mt-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {(['spent', 'earned'] as SpendingKind[]).map((value) => (
            <button key={value} type="button" onClick={() => setFilter(filter === value ? 'all' : value)} className={`pressable rounded-lg border px-4 py-2 text-xs font-semibold capitalize ${filter === value ? 'bg-white text-[#00011B]' : 'border-white/20 text-white/70 hover:text-white'}`} data-testid={`tab-filter-${value}`}>
              {value}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setShowSearch((value) => !value)} className="pressable grid size-9 place-items-center rounded-lg border border-white/20 text-white/70 hover:text-white" aria-label="Search history" data-testid="button-search-history">
            <Search size={15} />
          </button>
          <button type="button" onClick={handleExport} className="pressable inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white/70 hover:text-white" data-testid="button-export">
            {exported ? <Check size={14} /> : <Download size={14} />} {exported ? 'Saved' : 'Export'}
          </button>
        </div>
      </div>

      {showSearch && (
        <label className="mt-3 flex items-center gap-2 border-b border-white/20 py-2 text-sm">
          <Search size={15} className="text-white/40" />
          <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} className="w-full bg-transparent outline-none placeholder:text-white/35" placeholder="Search history" aria-label="Search history" data-testid="input-search-history" />
        </label>
      )}

      <div className="mt-6 flex rounded-xl border border-white/15 p-1" role="tablist" aria-label="Show all history">
        {(['all', 'spent', 'earned'] as FilterValue[]).map((value) => (
          <button key={value} type="button" role="tab" aria-selected={filter === value} onClick={() => setFilter(value)} className={`pressable flex-1 rounded-lg py-2 text-xs font-semibold capitalize ${filter === value ? 'bg-white text-[#00011B]' : 'text-white/55 hover:text-white'}`} data-testid={`tab-all-${value}`}>
            {value === 'all' ? 'Everything' : value}
          </button>
        ))}
      </div>

      <div className="mt-9 space-y-8">
        {Object.entries(grouped).map(([date, entries], groupIndex) => (
          <section key={date} className={`reveal reveal-delay-${Math.min(groupIndex + 1, 4)}`} aria-labelledby={`history-${date}`}>
            <div className="mb-3 flex items-center justify-between">
              <h2 id={`history-${date}`} className="text-sm font-semibold">{groupIndex === 0 ? 'Today' : formatDay(date)}</h2>
              <span className="text-xs text-white/38">{groupIndex === 0 ? '' : shortDay(date)}</span>
            </div>
            <div className="divide-y divide-white/12 border-y border-white/12">
              {entries.map((entry) => (
                <div key={entry.id} className="flex items-center gap-3 py-3.5" data-testid={`row-history-${entry.id}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{entry.title}</p>
                    <p className="mt-1 text-xs text-white/42">{entry.note} · {entry.time}</p>
                  </div>
                  <p className="text-sm font-semibold">{entry.kind === 'earned' ? '+' : '−'}{formatMoney(entry.amount)}</p>
                </div>
              ))}
            </div>
          </section>
        ))}
        {!filtered.length && (
          <div className="rounded-[24px] border border-dashed border-white/20 px-6 py-12 text-center">
            <p className="text-sm font-semibold">Nothing here yet.</p>
            <p className="mt-2 text-xs text-white/45">Try another filter or search.</p>
          </div>
        )}
      </div>
    </div>
  );
}