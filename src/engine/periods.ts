// Day / week / month / quarter / year windows and chart buckets.
import { isExpense, isIncome, sum } from './insights';
import type { Transaction } from './types';

export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';
export const PERIODS: { id: Period; label: string; short: string }[] = [
  { id: 'day', label: 'Day', short: 'D' },
  { id: 'week', label: 'Week', short: 'W' },
  { id: 'month', label: 'Month', short: 'M' },
  { id: 'quarter', label: 'Quarter', short: 'Q' },
  { id: 'year', label: 'Year', short: 'Y' },
];

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface Window { from: number; to: number; label: string; sub: string }

/** offset 0 = current period, -1 = previous, ... */
export function periodWindow(period: Period, ref: number, offset = 0): Window {
  const d = new Date(ref);
  let a: Date, b: Date, label: string, sub = '';
  switch (period) {
    case 'day': {
      a = new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset);
      b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1);
      label = offset === 0 ? 'Today' : offset === -1 ? 'Yesterday' : a.toLocaleDateString('en-IN', { weekday: 'long' });
      sub = a.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
      break;
    }
    case 'week': {
      const dow = (d.getDay() + 6) % 7; // Monday first
      a = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow + offset * 7);
      b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7);
      label = offset === 0 ? 'This week' : offset === -1 ? 'Last week' : `Week of ${a.getDate()} ${MON[a.getMonth()]}`;
      const e = new Date(b.getTime() - 1);
      sub = `${a.getDate()} ${MON[a.getMonth()]} – ${e.getDate()} ${MON[e.getMonth()]}`;
      break;
    }
    case 'month': {
      a = new Date(d.getFullYear(), d.getMonth() + offset, 1);
      b = new Date(a.getFullYear(), a.getMonth() + 1, 1);
      label = a.toLocaleDateString('en-IN', { month: 'long' });
      sub = String(a.getFullYear());
      break;
    }
    case 'quarter': {
      const q = Math.floor(d.getMonth() / 3) + offset;
      a = new Date(d.getFullYear(), q * 3, 1);
      b = new Date(a.getFullYear(), a.getMonth() + 3, 1);
      const qi = Math.floor(a.getMonth() / 3) + 1;
      label = `Q${qi} ${a.getFullYear()}`;
      sub = `${MON[a.getMonth()]} – ${MON[a.getMonth() + 2]}`;
      break;
    }
    case 'year': {
      a = new Date(d.getFullYear() + offset, 0, 1);
      b = new Date(a.getFullYear() + 1, 0, 1);
      label = String(a.getFullYear());
      sub = 'Jan – Dec';
      break;
    }
  }
  return { from: a.getTime(), to: b.getTime() - 1, label, sub };
}

export interface Bucket { start: number; end: number; label: string; income: number; expense: number }

export function periodBuckets(txns: Transaction[], period: Period, w: Window): Bucket[] {
  const edges: { start: number; end: number; label: string }[] = [];
  const s = new Date(w.from);
  if (period === 'day') {
    for (let h = 0; h < 24; h += 2) {
      const a = new Date(s.getFullYear(), s.getMonth(), s.getDate(), h).getTime();
      edges.push({ start: a, end: a + 2 * 3600e3 - 1, label: h % 6 === 0 ? `${h === 0 ? 12 : h > 12 ? h - 12 : h}${h < 12 ? 'a' : 'p'}` : '' });
    }
  } else if (period === 'week' || period === 'month') {
    for (let t = new Date(s); t.getTime() <= w.to; t.setDate(t.getDate() + 1)) {
      const a = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
      const lbl = period === 'week' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'][t.getDay()] : [1, 8, 15, 22, 29].includes(t.getDate()) ? String(t.getDate()) : '';
      edges.push({ start: a, end: a + 86400e3 - 1, label: lbl });
    }
  } else if (period === 'quarter') {
    for (let t = new Date(s); t.getTime() <= w.to; t.setDate(t.getDate() + 7)) {
      const a = t.getTime();
      edges.push({ start: a, end: Math.min(w.to, a + 7 * 86400e3 - 1), label: t.getDate() <= 7 ? MON[t.getMonth()] : '' });
    }
  } else {
    for (let m = 0; m < 12; m++) {
      const a = new Date(s.getFullYear(), m, 1).getTime();
      edges.push({ start: a, end: new Date(s.getFullYear(), m + 1, 1).getTime() - 1, label: MON[m][0] });
    }
  }
  const inWin = txns.filter((t) => t.date >= w.from && t.date <= w.to);
  return edges.map((e) => {
    const inB = inWin.filter((t) => t.date >= e.start && t.date <= e.end);
    return { ...e, income: sum(inB.filter(isIncome)), expense: sum(inB.filter(isExpense)) };
  });
}
