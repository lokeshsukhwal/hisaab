// Credit-card hub logic (the "CRED" side of Hisaab): per-card spend, limits, utilisation,
// due dates, hidden charges and duplicate spends.

import { accountKeyOf } from './insights';
import type { Transaction } from './types';
import type { Upcoming } from './upcoming';

export interface CardSummary {
  key: string;
  bank: string;
  bankCode: string;
  last4?: string;
  spentThisCycle: number;
  spentLastCycle: number;
  paid: number;
  availableLimit?: number;
  /** estimated: available limit + what's outstanding this cycle */
  totalLimit?: number;
  utilisation?: number; // 0..1
  /** amount currently used on the card (from the limit SMS), if known */
  outstanding: number;
  due?: Upcoming;
  charges: Transaction[];
  topMerchants: { name: string; amount: number }[];
}

/** Card statement cycles vary; we use calendar months, which is close enough for tracking. */
export function cardSummaries(txns: Transaction[], upcoming: Upcoming[], now = Date.now()): CardSummary[] {
  const d = new Date(now);
  const cycleFrom = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const lastFrom = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
  const cards = new Map<string, Transaction[]>();
  for (const t of txns) {
    if (t.accountKind !== 'credit_card') continue;
    const k = accountKeyOf(t);
    cards.set(k, [...(cards.get(k) ?? []), t]);
  }
  const out: CardSummary[] = [];
  for (const [key, list] of cards) {
    const sorted = [...list].sort((a, b) => b.date - a.date);
    const first = sorted[0];
    const spent = (from: number, to: number) => list.filter((t) => t.type === 'debit' && t.date >= from && t.date < to && t.category !== 'cc_bill').reduce((s, t) => s + t.amount, 0);
    const spentThisCycle = spent(cycleFrom, Infinity);
    const avail = sorted.find((t) => t.availableLimit !== undefined)?.availableLimit;
    // the card's full limit ≈ the highest "available + this spend" ever reported
    const seen = list.filter((t) => t.availableLimit !== undefined).map((t) => (t.availableLimit ?? 0) + (t.type === 'debit' ? t.amount : 0));
    const totalLimit = seen.length ? Math.max(...seen) : undefined;
    const outstanding = totalLimit !== undefined && avail !== undefined ? Math.max(0, totalLimit - avail) : spentThisCycle;
    const merchants = new Map<string, number>();
    for (const t of list.filter((x) => x.type === 'debit' && x.date >= cycleFrom)) merchants.set(t.merchant ?? 'Other', (merchants.get(t.merchant ?? 'Other') ?? 0) + t.amount);
    out.push({
      key,
      bank: first.bank,
      bankCode: first.bankCode,
      last4: first.accountLast4,
      spentThisCycle,
      spentLastCycle: spent(lastFrom, cycleFrom),
      paid: list.filter((t) => t.type === 'credit' && t.category === 'cc_bill' && t.date >= lastFrom).reduce((s, t) => s + t.amount, 0),
      availableLimit: avail,
      totalLimit,
      utilisation: totalLimit ? Math.min(1, outstanding / totalLimit) : undefined,
      outstanding,
      due: upcoming.filter((u) => u.kind === 'card_due' && (!u.last4 || !first.accountLast4 || u.last4 === first.accountLast4) && u.bank === first.bank).sort((a, b) => a.dueDate - b.dueDate)[0],
      charges: list.filter((t) => t.category === 'fees'),
      topMerchants: [...merchants.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount).slice(0, 4),
    });
  }
  return out.sort((a, b) => b.spentThisCycle - a.spentThisCycle);
}

/** The same amount to the same place twice within 15 minutes — often a double charge. */
export function findDuplicateCharges(txns: Transaction[], sinceDays = 60): [Transaction, Transaction][] {
  const since = Date.now() - sinceDays * 86400e3;
  const debits = txns.filter((t) => t.type === 'debit' && t.date >= since && t.merchant && !t.isSelfTransfer).sort((a, b) => a.date - b.date);
  const pairs: [Transaction, Transaction][] = [];
  for (let i = 0; i < debits.length; i++) {
    for (let j = i + 1; j < debits.length && debits[j].date - debits[i].date < 15 * 60e3; j++) {
      const a = debits[i], b = debits[j];
      if (a.amount === b.amount && a.merchant === b.merchant && a.amount >= 50 && (!a.refNo || !b.refNo || a.refNo !== b.refNo)) pairs.push([a, b]);
    }
  }
  return pairs;
}

/** Credit utilisation guidance used by credit bureaus' scoring models. */
export function utilisationAdvice(u?: number): { label: string; tone: 'good' | 'warn' | 'bad' } | undefined {
  if (u === undefined) return undefined;
  if (u <= 0.3) return { label: 'Healthy — under 30% of your limit', tone: 'good' };
  if (u <= 0.5) return { label: 'Getting high — try to stay under 30%', tone: 'warn' };
  return { label: 'High usage can lower your credit score', tone: 'bad' };
}
