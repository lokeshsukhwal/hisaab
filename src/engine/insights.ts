// The "personal CA": totals, breakdowns and plain-language advice.

import { categoryMeta } from './categories';
import { merchantKey } from './categorizer';
import type { CategoryId, Persona, Transaction } from './types';

export const isExpense = (t: Transaction) => t.type === 'debit' && categoryMeta(t.category).kind === 'expense';
export const isIncome = (t: Transaction) => t.type === 'credit' && categoryMeta(t.category).kind === 'income';

export function monthBounds(ref: number | Date, offset = 0): { from: number; to: number } {
  const d = new Date(ref);
  const from = new Date(d.getFullYear(), d.getMonth() + offset, 1).getTime();
  const to = new Date(d.getFullYear(), d.getMonth() + offset + 1, 1).getTime() - 1;
  return { from, to };
}

export const inRange = (txns: Transaction[], from: number, to: number) => txns.filter((t) => t.date >= from && t.date <= to);

export interface Slice { key: string; label: string; amount: number; count: number; color?: string; emoji?: string }

export interface Summary {
  income: number;
  expense: number;
  net: number;
  savingsRate: number; // 0..1, can be negative
  byCategory: Slice[]; // expenses
  incomeByCategory: Slice[];
  count: number;
}

function group(txns: Transaction[], keyOf: (t: Transaction) => string, labelOf: (t: Transaction) => string): Slice[] {
  const map = new Map<string, Slice>();
  for (const t of txns) {
    const k = keyOf(t);
    const s = map.get(k) ?? { key: k, label: labelOf(t), amount: 0, count: 0 };
    s.amount += t.amount;
    s.count++;
    map.set(k, s);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

export function summarize(txns: Transaction[]): Summary {
  const exp = txns.filter(isExpense);
  const inc = txns.filter(isIncome);
  const income = sum(inc);
  const expense = sum(exp);
  const withMeta = (s: Slice): Slice => {
    const m = categoryMeta(s.key as CategoryId);
    return { ...s, label: m.label, color: m.color, emoji: m.emoji };
  };
  return {
    income,
    expense,
    net: income - expense,
    savingsRate: income > 0 ? (income - expense) / income : 0,
    byCategory: group(exp, (t) => t.category, (t) => t.category).map(withMeta),
    incomeByCategory: group(inc, (t) => t.category, (t) => t.category).map(withMeta),
    count: txns.length,
  };
}

export const sum = (txns: Transaction[]) => Math.round(txns.reduce((a, t) => a + t.amount, 0) * 100) / 100;

export interface AccountSummary {
  key: string;
  bank: string;
  bankCode: string;
  last4?: string;
  kind: Transaction['accountKind'];
  inflow: number;
  outflow: number;
  count: number;
  balance?: number;
  balanceAt?: number;
}

export const accountKeyOf = (t: Pick<Transaction, 'bankCode' | 'accountLast4' | 'accountKind'>) =>
  `${t.bankCode}-${t.accountKind}-${t.accountLast4 ?? 'x'}`;

export function accountsSummary(txns: Transaction[]): AccountSummary[] {
  const map = new Map<string, AccountSummary>();
  for (const t of [...txns].sort((a, b) => a.date - b.date)) {
    const k = accountKeyOf(t);
    const a = map.get(k) ?? { key: k, bank: t.bank, bankCode: t.bankCode, last4: t.accountLast4, kind: t.accountKind, inflow: 0, outflow: 0, count: 0 };
    if (t.type === 'credit') a.inflow += t.amount; else a.outflow += t.amount;
    a.count++;
    if (t.balance !== undefined) { a.balance = t.balance; a.balanceAt = t.date; }
    map.set(k, a);
  }
  return [...map.values()].sort((a, b) => b.outflow + b.inflow - (a.outflow + a.inflow));
}

export function dailySpend(txns: Transaction[], from: number, to: number): { day: number; amount: number }[] {
  const days: { day: number; amount: number }[] = [];
  const start = new Date(from);
  for (let d = new Date(start); d.getTime() <= to; d.setDate(d.getDate() + 1)) {
    const s = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const e = s + 86400e3 - 1;
    days.push({ day: s, amount: sum(txns.filter((t) => isExpense(t) && t.date >= s && t.date <= e)) });
  }
  return days;
}

// ---------- recurring payments / subscriptions ----------
export interface Recurring { key: string; name: string; category: CategoryId; avgAmount: number; months: number; lastDate: number }

export function findRecurring(txns: Transaction[]): Recurring[] {
  const byMerchant = new Map<string, Transaction[]>();
  for (const t of txns.filter(isExpense)) {
    const k = merchantKey(t);
    if (!k || /qrmerchant/.test(k) || t.category === 'cash_withdrawal') continue;
    byMerchant.set(k, [...(byMerchant.get(k) ?? []), t]);
  }
  const out: Recurring[] = [];
  for (const [k, list] of byMerchant) {
    const months = new Set(list.map((t) => { const d = new Date(t.date); return `${d.getFullYear()}-${d.getMonth()}`; }));
    if (months.size < 2) continue;
    const amounts = list.map((t) => t.amount);
    const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const steady = amounts.every((a) => Math.abs(a - avg) / avg < 0.15);
    const perMonth = list.length / months.size;
    if (!steady || perMonth > 1.5) continue; // daily milk/coffee is a habit, not a subscription
    const last = list.reduce((a, b) => (a.date > b.date ? a : b));
    out.push({ key: k, name: last.merchant ?? k, category: last.category, avgAmount: Math.round(avg), months: months.size, lastDate: last.date });
  }
  return out.sort((a, b) => b.avgAmount - a.avgAmount);
}

// ---------- 50 / 30 / 20 ----------
export function needsWantsSavings(s: Summary) {
  let need = 0, want = 0, saving = 0;
  for (const c of s.byCategory) {
    const b = categoryMeta(c.key as CategoryId).bucket;
    if (b === 'need') need += c.amount; else if (b === 'saving') saving += c.amount; else want += c.amount;
  }
  const leftover = Math.max(0, s.income - s.expense);
  return { need, want, saving: saving + leftover, base: s.income > 0 ? s.income : s.expense };
}

// ---------- safe to spend ----------
export function safeToSpendPerDay(txns: Transaction[], now: number, savingsGoalPct = 0.2): { perDay: number; daysLeft: number; budgetLeft: number; incomeBase: number } {
  const { from, to } = monthBounds(now);
  const month = summarize(inRange(txns, from, to));
  let incomeBase = month.income;
  if (incomeBase === 0) {
    const prev = [1, 2, 3].map((i) => summarize(inRange(txns, monthBounds(now, -i).from, monthBounds(now, -i).to)).income).filter((x) => x > 0);
    incomeBase = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
  }
  const daysLeft = Math.max(1, Math.ceil((to - now) / 86400e3));
  const budgetLeft = incomeBase * (1 - savingsGoalPct) - month.expense;
  return { perDay: Math.max(0, Math.floor(budgetLeft / daysLeft)), daysLeft, budgetLeft, incomeBase };
}

// ---------- advice ----------
export interface Insight { id: string; tone: 'good' | 'warn' | 'info'; title: string; body: string }

export const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

const PERSONA_TIPS: Record<Persona, string[]> = {
  student: [
    'Fix a weekly pocket-money limit and check "Safe to spend" before ordering food.',
    'Food delivery is usually the biggest leak for students — cooking twice a week saves a lot.',
    'Even ₹500 a month in a SIP builds the habit early.',
  ],
  salaried: [
    'Pay yourself first: set a SIP/RD for the day after salary credit.',
    'Keep 6 months of expenses as an emergency fund before investing aggressively.',
    'Pay the credit card "total due", never only the "minimum due" — card interest is 36–42% a year.',
  ],
  business: [
    'Keep business and personal spending in separate bank accounts — Hisaab shows them side by side.',
    'Set aside a fixed % of every business receipt for GST and income tax.',
    'Watch "Received from People" — it is your sales inflow when customers pay by UPI.',
  ],
  farmer: [
    'Income comes in seasons — divide harvest income by 12 to know your safe monthly spend.',
    'Kisan Credit Card loans are cheaper than private lenders; repay on time to keep the interest subsidy.',
    'Keep crop insurance (PMFBY) premiums in your yearly budget.',
  ],
  homemaker: [
    'Groceries and dairy are the core of the home budget — compare month to month here.',
    'Small UPI payments add up; check "Paid to People" and "Other Spends" weekly.',
    'Recurring bills (electricity, gas, recharge) are listed under Subscriptions so nothing is missed.',
  ],
  other: [
    'Track for one full month before setting budgets — real numbers beat guesses.',
    'Aim to save at least 20% of what comes in.',
    'Review the "Other Spends" list weekly and teach Hisaab the right category once.',
  ],
};

export function buildInsights(txns: Transaction[], persona: Persona, now: number): Insight[] {
  const out: Insight[] = [];
  const cur = summarize(inRange(txns, monthBounds(now).from, monthBounds(now).to));
  const prevB = monthBounds(now, -1);
  const prev = summarize(inRange(txns, prevB.from, prevB.to));
  const dayOfMonth = new Date(now).getDate();
  const daysInMonth = new Date(new Date(now).getFullYear(), new Date(now).getMonth() + 1, 0).getDate();

  if (cur.income > 0 && dayOfMonth < 12) {
    out.push({ id: 'early', tone: 'info', title: `${inr(cur.income)} in, ${inr(cur.expense)} out so far`, body: `${daysInMonth - dayOfMonth} days to go this month. Keep an eye on "Safe to spend" each day.` });
  } else if (cur.income > 0) {
    const rate = cur.savingsRate;
    if (rate >= 0.3) out.push({ id: 'save-good', tone: 'good', title: `You're saving ${Math.round(rate * 100)}% this month`, body: 'Excellent. Move the surplus into an SIP or FD so it doesn\'t get spent.' });
    else if (rate >= 0.1) out.push({ id: 'save-ok', tone: 'info', title: `Savings rate: ${Math.round(rate * 100)}%`, body: 'Decent, but 20%+ is the healthy target. Trim one "want" category to get there.' });
    else out.push({ id: 'save-low', tone: 'warn', title: rate < 0 ? 'Spending more than you earned' : `Only ${Math.round(rate * 100)}% saved so far`, body: `You've spent ${inr(cur.expense)} against ${inr(cur.income)} income this month.` });
  }

  // projected month-end spend
  if (dayOfMonth >= 5 && cur.expense > 0) {
    const projected = (cur.expense / dayOfMonth) * daysInMonth;
    if (prev.expense > 0 && projected > prev.expense * 1.15) {
      out.push({ id: 'pace', tone: 'warn', title: `On track to spend ${inr(projected)} this month`, body: `That's ${Math.round((projected / prev.expense - 1) * 100)}% more than last month (${inr(prev.expense)}).` });
    }
  }

  // category jumps vs last month
  for (const c of cur.byCategory.slice(0, 6)) {
    const p = prev.byCategory.find((x) => x.key === c.key);
    if (p && p.amount > 500 && c.amount > p.amount * 1.3) {
      out.push({ id: `jump-${c.key}`, tone: 'warn', title: `${c.emoji} ${c.label} up ${Math.round((c.amount / p.amount - 1) * 100)}%`, body: `${inr(c.amount)} this month vs ${inr(p.amount)} last month.` });
    }
  }

  const food = cur.byCategory.find((c) => c.key === 'food');
  if (food && cur.expense > 0 && food.amount / cur.expense > 0.2) {
    out.push({ id: 'food', tone: 'info', title: `Food & dining is ${Math.round((food.amount / cur.expense) * 100)}% of spending`, body: `${food.count} orders/bills worth ${inr(food.amount)}. Cutting 3 orders a week saves roughly ${inr((food.amount / Math.max(food.count, 1)) * 12)} a month.` });
  }

  const fees = cur.byCategory.find((c) => c.key === 'fees');
  if (fees) out.push({ id: 'fees', tone: 'warn', title: `${inr(fees.amount)} lost to bank charges`, body: 'Check for minimum-balance or late-payment charges — most can be avoided.' });

  const rec = findRecurring(txns);
  if (rec.length) {
    const total = rec.reduce((a, r) => a + r.avgAmount, 0);
    out.push({ id: 'recurring', tone: 'info', title: `${rec.length} recurring payments ≈ ${inr(total)}/month`, body: rec.slice(0, 4).map((r) => r.name).join(', ') + '. Cancel the ones you no longer use.' });
  }

  const nws = needsWantsSavings(cur);
  if (nws.base > 0 && nws.want / nws.base > 0.35) {
    out.push({ id: 'wants', tone: 'warn', title: `Wants are ${Math.round((nws.want / nws.base) * 100)}% of income`, body: 'The 50/30/20 rule suggests keeping wants (eating out, shopping, entertainment) under 30%.' });
  }

  const tip = PERSONA_TIPS[persona][new Date(now).getDate() % PERSONA_TIPS[persona].length];
  out.push({ id: 'tip', tone: 'info', title: 'CA tip for you', body: tip });
  return out;
}
