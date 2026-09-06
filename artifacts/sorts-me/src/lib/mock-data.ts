export type SpendingKind = 'spent' | 'earned';

export type SpendingEntry = {
  id: string;
  title: string;
  note: string;
  amount: number;
  kind: SpendingKind;
  date: string;
  time: string;
  category: string;
  tags?: string[];
};

export const mockEntries: SpendingEntry[] = [
  { id: 'groceries-1', title: 'Whole Foods Market', note: 'Groceries', amount: 48.2, kind: 'spent', date: '2026-09-06', time: '4:36 PM', category: 'Food', tags: ['card', 'this-month'] },
  { id: 'train-1', title: 'Metro transit', note: 'Getting around', amount: 2.75, kind: 'spent', date: '2026-09-06', time: '8:12 AM', category: 'Travel', tags: ['card', 'this-month', 'recurring'] },
  { id: 'coffee-1', title: 'Ritual Coffee', note: 'Morning coffee', amount: 5.5, kind: 'spent', date: '2026-09-06', time: '7:48 AM', category: 'Food', tags: ['card', 'this-month'] },
  { id: 'pay-1', title: 'Freelance transfer', note: 'Deposit', amount: 320, kind: 'earned', date: '2026-09-05', time: '2:15 PM', category: 'Income', tags: ['this-month'] },
  { id: 'market-1', title: 'Local farmers market', note: 'Fresh produce', amount: 26.4, kind: 'spent', date: '2026-09-05', time: '10:03 AM', category: 'Food', tags: ['card', 'this-month'] },
  { id: 'book-1', title: 'City Lights Books', note: 'A little reading', amount: 18, kind: 'spent', date: '2026-09-04', time: '6:27 PM', category: 'Personal', tags: ['card', 'this-month'] },
  { id: 'rideshare-1', title: 'Lyft', note: 'Getting around', amount: 14.8, kind: 'spent', date: '2026-09-04', time: '9:41 AM', category: 'Travel', tags: ['card', 'this-month', 'recurring'] },
  { id: 'pay-2', title: 'Studio retainer', note: 'Deposit', amount: 180, kind: 'earned', date: '2026-09-03', time: '11:20 AM', category: 'Income', tags: ['this-month', 'recurring'] },
  { id: 'dinner-1', title: 'Mijote', note: 'Dinner out', amount: 64.25, kind: 'spent', date: '2026-09-02', time: '8:08 PM', category: 'Food', tags: ['card', 'this-month'] },
];

export const amountDefault = 650;
export const dailyBudgetDefault = 80;
export const todaySpentDefault = 56.45;

export const formatMoney = (amount: number, hidden = false) => (
  hidden ? '••••' : `$${amount.toFixed(2)}`
);

export const formatDay = (date: string) => {
  const parsed = new Date(`${date}T12:00:00`);
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).format(parsed);
};

export const shortDay = (date: string) => {
  const parsed = new Date(`${date}T12:00:00`);
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(parsed);
};
