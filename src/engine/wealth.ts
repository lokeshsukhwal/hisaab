// Net worth, goals, emergency fund, tax-saving (80C) tracking and investing guidance.
// Rates below are reference figures for India and change over time — the app shows them
// with an "as of" label and never promises returns.

import { inr, inRange, isExpense, monthBounds, summarize } from './insights';
import type { Persona, Transaction } from './types';

export type AssetType = 'bank' | 'fd' | 'mutual_fund' | 'stocks' | 'epf_ppf' | 'gold' | 'property' | 'crypto' | 'other';
export type LiabilityType = 'home_loan' | 'car_loan' | 'personal_loan' | 'education_loan' | 'credit_card' | 'other';

export interface Holding { id: string; name: string; type: AssetType | LiabilityType; value: number; updatedAt: number }
export interface Goal { id: string; name: string; target: number; saved: number; deadline: number; icon: string; createdAt: number }

export const ASSET_TYPES: { id: AssetType; label: string; icon: string; color: string }[] = [
  { id: 'fd', label: 'Fixed deposits', icon: 'lock-closed', color: '#60A5FA' },
  { id: 'mutual_fund', label: 'Mutual funds', icon: 'trending-up', color: '#34D399' },
  { id: 'stocks', label: 'Stocks', icon: 'stats-chart', color: '#A78BFA' },
  { id: 'epf_ppf', label: 'EPF / PPF / NPS', icon: 'shield-checkmark', color: '#2DD4BF' },
  { id: 'gold', label: 'Gold', icon: 'diamond', color: '#FBBF24' },
  { id: 'property', label: 'Property', icon: 'home', color: '#F472B6' },
  { id: 'crypto', label: 'Crypto', icon: 'logo-bitcoin', color: '#FB923C' },
  { id: 'other', label: 'Other asset', icon: 'cube', color: '#9CA3AF' },
];
export const LIABILITY_TYPES: { id: LiabilityType; label: string; icon: string; color: string }[] = [
  { id: 'home_loan', label: 'Home loan', icon: 'home', color: '#FB7185' },
  { id: 'car_loan', label: 'Car / bike loan', icon: 'car', color: '#F87171' },
  { id: 'personal_loan', label: 'Personal loan', icon: 'cash', color: '#EF4444' },
  { id: 'education_loan', label: 'Education loan', icon: 'school', color: '#F97316' },
  { id: 'credit_card', label: 'Card dues', icon: 'card', color: '#E11D48' },
  { id: 'other', label: 'Other loan', icon: 'remove-circle', color: '#9CA3AF' },
];

export interface NetWorth { assets: number; liabilities: number; net: number; bankBalances: number }

export function netWorth(bankBalances: number, assets: Holding[], liabilities: Holding[]): NetWorth {
  const a = assets.reduce((s, x) => s + x.value, 0) + bankBalances;
  const l = liabilities.reduce((s, x) => s + x.value, 0);
  return { assets: a, liabilities: l, net: a - l, bankBalances };
}

/** Monthly amount needed to reach a goal by its deadline. */
export function goalMonthly(g: Goal, now = Date.now()): number {
  const months = Math.max(1, Math.ceil((g.deadline - now) / (30.44 * 86400e3)));
  return Math.max(0, Math.ceil((g.target - g.saved) / months));
}

/** Future value of a monthly SIP at an assumed annual return (compounded monthly). */
export function sipFutureValue(monthly: number, years: number, annualRate: number): { invested: number; value: number; gain: number } {
  const n = Math.round(years * 12);
  const r = annualRate / 12;
  const value = r === 0 ? monthly * n : monthly * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
  const invested = monthly * n;
  return { invested, value: Math.round(value), gain: Math.round(value - invested) };
}

export function lumpsumFutureValue(amount: number, years: number, annualRate: number) {
  const value = amount * Math.pow(1 + annualRate, years);
  return { invested: amount, value: Math.round(value), gain: Math.round(value - amount) };
}

/** Average monthly spend over the last 3 full months (for emergency-fund sizing). */
export function avgMonthlyExpense(txns: Transaction[], now = Date.now()): number {
  const vals = [1, 2, 3].map((i) => { const b = monthBounds(now, -i); return summarize(inRange(txns, b.from, b.to)).expense; }).filter((v) => v > 0);
  if (vals.length) return vals.reduce((a, b) => a + b, 0) / vals.length;
  const b = monthBounds(now);
  return summarize(inRange(txns, b.from, b.to)).expense;
}

export function avgMonthlyIncome(txns: Transaction[], now = Date.now()): number {
  const vals = [1, 2, 3].map((i) => { const b = monthBounds(now, -i); return summarize(inRange(txns, b.from, b.to)).income; }).filter((v) => v > 0);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
}

// ---------- Section 80C (old tax regime) ----------
export const LIMIT_80C = 150000;

/** Indian financial year (April–March) containing `now`. */
export function financialYear(now = Date.now()) {
  const d = new Date(now);
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return { from: new Date(y, 3, 1).getTime(), to: new Date(y + 1, 3, 1).getTime() - 1, label: `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}` };
}

export function tax80C(txns: Transaction[], now = Date.now()) {
  const fy = financialYear(now);
  const elig = txns.filter((t) => isExpense(t) && t.date >= fy.from && t.date <= fy.to && (
    (t.category === 'investment' && /\b(ELSS|tax ?saver|PPF|NPS|sukanya|SSY|NSC)\b/i.test(`${t.merchant} ${t.raw}`)) ||
    (t.category === 'insurance' && /\b(LIC|life|term)\b/i.test(`${t.merchant} ${t.raw}`)) ||
    /\b(PPF|ELSS|tuition fee)\b/i.test(`${t.merchant} ${t.raw}`)
  ));
  const used = Math.min(LIMIT_80C, elig.reduce((s, t) => s + t.amount, 0));
  return { fy: fy.label, used, left: LIMIT_80C - used, items: elig };
}

// ---------- investing guidance ----------
export interface Option { name: string; returns: string; risk: 'Very low' | 'Low' | 'Medium' | 'High'; horizon: string; why: string }

/** Reference returns as of Dec 2026 (small-savings rates are set quarterly by the government). */
export const RATES_AS_OF = 'Dec 2026';
export const OPTIONS: Record<'safe' | 'medium' | 'growth' | 'tax', Option[]> = {
  safe: [
    { name: 'Liquid fund / sweep FD', returns: '~6–7% a year', risk: 'Very low', horizon: 'Any time', why: 'Best place for your emergency fund — withdraw within a day.' },
    { name: 'Bank fixed deposit', returns: '~6–7.5% a year', risk: 'Very low', horizon: '1–5 years', why: 'Guaranteed returns; insured up to ₹5 lakh per bank.' },
    { name: 'PPF', returns: '7.1% tax-free', risk: 'Very low', horizon: '15 years', why: 'Government-backed, tax-free, counts for 80C.' },
  ],
  medium: [
    { name: 'National Savings Certificate', returns: '7.7% a year', risk: 'Very low', horizon: '5 years', why: 'Fixed government rate, counts for 80C.' },
    { name: 'Short-duration debt funds', returns: '~6.5–8% a year', risk: 'Low', horizon: '1–3 years', why: 'Steadier than equity for goals 1–3 years away.' },
    { name: 'Balanced advantage / hybrid funds', returns: 'historically ~8–11%', risk: 'Medium', horizon: '3–5 years', why: 'Mix of equity and debt that rebalances itself.' },
  ],
  growth: [
    { name: 'Nifty 50 index fund (SIP)', returns: 'historically ~10–13% over long periods', risk: 'High', horizon: '7+ years', why: 'Low cost, owns India\'s 50 largest companies. Ups and downs are normal.' },
    { name: 'Flexi-cap / multi-cap funds', returns: 'historically ~11–14%', risk: 'High', horizon: '7+ years', why: 'Diversified across company sizes.' },
    { name: 'NPS (equity share)', returns: 'historically ~9–12%', risk: 'Medium', horizon: 'Till 60', why: 'Retirement-locked; extra ₹50,000 deduction under 80CCD(1B) in the old regime.' },
  ],
  tax: [
    { name: 'ELSS fund', returns: 'historically ~11–14%', risk: 'High', horizon: '3-year lock-in', why: 'Shortest lock-in among 80C options.' },
    { name: 'PPF', returns: '7.1% tax-free', risk: 'Very low', horizon: '15 years', why: 'Safest 80C option.' },
    { name: 'Sukanya Samriddhi (for a daughter)', returns: '8.2% tax-free', risk: 'Very low', horizon: 'Till she is 21', why: 'Highest small-savings rate; 80C eligible.' },
  ],
};

export interface InvestPlan {
  monthlySurplus: number;
  emergencyTarget: number;
  emergencyHave: number;
  steps: { title: string; body: string; amount?: number }[];
}

/** A simple, rules-based plan: emergency fund first, then high-interest debt, then goals and long-term investing. */
export function investPlan(txns: Transaction[], bankBalances: number, persona: Persona, cardDues: number, now = Date.now()): InvestPlan {
  const exp = avgMonthlyExpense(txns, now);
  const inc = avgMonthlyIncome(txns, now);
  const surplus = Math.max(0, inc - exp);
  const months = persona === 'business' || persona === 'farmer' ? 9 : 6;
  const target = Math.round(exp * months);
  const steps: InvestPlan['steps'] = [];
  if (cardDues > 0) steps.push({ title: 'Clear credit card dues in full first', body: `Card interest is about 36–42% a year — no investment beats that. Pay the full ${inr(cardDues)}, not just the minimum.`, amount: cardDues });
  if (bankBalances < target) {
    steps.push({ title: `Build an emergency fund of ${inr(target)}`, body: `${months} months of expenses, kept in a liquid fund or sweep FD. You have about ${inr(bankBalances)} in the bank now — put ${inr(Math.min(surplus, Math.max(0, target - bankBalances)) * 0.5)} a month here until it's full.`, amount: target - bankBalances });
  }
  steps.push({ title: 'Get covered before you invest more', body: 'A term life cover (if anyone depends on you) and health insurance protect your savings from one bad event.' });
  if (surplus > 0) {
    const longTerm = Math.round((surplus * (bankBalances >= target ? 0.7 : 0.4)) / 500) * 500;
    if (longTerm >= 500) {
      const fv = sipFutureValue(longTerm, 10, 0.11);
      steps.push({ title: `Start a monthly SIP of about ${inr(longTerm)}`, body: `In a Nifty 50 index fund for goals 7+ years away. At an assumed 11% a year it could grow to roughly ${inr(fv.value)} in 10 years (${inr(fv.invested)} invested). Returns are not guaranteed.`, amount: longTerm });
    }
  }
  return { monthlySurplus: surplus, emergencyTarget: target, emergencyHave: bankBalances, steps };
}
