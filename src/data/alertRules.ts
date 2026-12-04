// Decides which proactive alerts to send — pure logic, platform-free.
import { categoryMeta, findDuplicateCharges, inr, inRange, isExpense, monthBounds, needsWantsSavings, safeToSpendPerDay, summarize, type Transaction, type Upcoming } from '@/engine';

import type { AppState } from './store';

export interface Alert { title: string; body: string; at?: number; /** alerts with a key are sent at most once */ key?: string }

export function computeAlerts(prev: AppState, next: AppState, added: Transaction[], newUpcoming: Upcoming[]): Alert[] {
  const out: Alert[] = [];
  const now = Date.now();

  for (const u of newUpcoming) {
    const remind = u.dueDate - 86400e3;
    out.push({
      title: u.kind === 'card_due' ? `💳 ${u.name} due tomorrow` : `🔔 ${u.name} auto-debit tomorrow`,
      body: `${inr(u.amount)} ${u.kind === 'card_due' ? `due${u.minDue ? ` (minimum ${inr(u.minDue)})` : ''}. Pay in full to avoid 36–42% interest.` : 'will be debited. Keep enough balance.'}`,
      at: remind > now ? remind : undefined,
    });
  }

  // a first big import shouldn't buzz the phone 300 times
  if (added.length === 0 || added.length > 5) return out;

  for (const t of added) {
    if (t.category === 'salary') {
      const s = safeToSpendPerDay(next.transactions, now, next.savingsGoalPct);
      out.push({ title: `💼 Salary credited: ${inr(t.amount)}`, body: `Move ${inr(t.amount * next.savingsGoalPct)} to savings today. Safe to spend: ${inr(s.perDay)}/day this month.` });
      continue;
    }
    if (isExpense(t)) {
      const recent = next.transactions.filter((x) => isExpense(x) && x.date > now - 60 * 86400e3 && x.id !== t.id).map((x) => x.amount).sort((a, b) => a - b);
      const median = recent.length ? recent[Math.floor(recent.length / 2)] : 0;
      if (t.amount >= 5000 && t.amount > median * 8) {
        out.push({ title: `Big spend: ${inr(t.amount)}`, body: `${t.merchant ?? categoryMeta(t.category).label} · ${categoryMeta(t.category).label}. Not you? Contact ${t.bank} right away.` });
      }
    }
    if (t.balance !== undefined && t.balance < 2000 && t.accountKind === 'bank') {
      out.push({ title: `Low balance in ${t.bank}`, body: `Only ${inr(t.balance)} left in ••${t.accountLast4 ?? ''}. Upcoming auto-debits may fail.` });
    }
  }

  // budget thresholds crossed by these new payments
  const b = monthBounds(now);
  const spentBy = (txns: Transaction[], cat: string) => txns.filter((x) => isExpense(x) && x.category === cat && x.date >= b.from && x.date <= b.to).reduce((s, x) => s + x.amount, 0);
  for (const [cat, limit] of Object.entries(next.budgets)) {
    if (!limit) continue;
    const before = spentBy(prev.transactions, cat);
    const after = spentBy(next.transactions, cat);
    const m = categoryMeta(cat as never);
    if (before < limit && after >= limit) out.push({ title: `${m.emoji} ${m.label} budget crossed`, body: `${inr(after)} spent of ${inr(limit)} this month.` });
    else if (before < limit * 0.8 && after >= limit * 0.8) out.push({ title: `${m.emoji} 80% of ${m.label} budget used`, body: `${inr(limit - after)} left for the rest of the month.` });
  }
  // spending rules (50/30/20) and pace — checked against the whole month so far
  const month = summarize(inRange(next.transactions, b.from, b.to));
  const mk = `${new Date(now).getFullYear()}-${new Date(now).getMonth()}`;
  const day = new Date(now).getDate();
  const dim = new Date(new Date(now).getFullYear(), new Date(now).getMonth() + 1, 0).getDate();
  if (month.income > 0) {
    const nws = needsWantsSavings(month);
    if (nws.want / month.income > 0.3) out.push({ key: `wants-${mk}`, title: '⚠️ Wants are over 30% of income', body: `${inr(nws.want)} on eating out, shopping and fun this month. The 50/30/20 rule keeps wants under ${inr(month.income * 0.3)}.` });
    const projected = (month.expense / Math.max(1, day)) * dim;
    if (day >= 7 && projected > month.income * (1 - next.savingsGoalPct)) out.push({ key: `pace-${mk}`, title: 'You\'re spending faster than planned', body: `At this pace you'll spend about ${inr(projected)} this month and miss your ${Math.round(next.savingsGoalPct * 100)}% savings goal. Safe to spend now: ${inr(safeToSpendPerDay(next.transactions, now, next.savingsGoalPct).perDay)}/day.` });
    if (month.expense > month.income) out.push({ key: `over-${mk}`, title: '🔴 Spent more than you earned', body: `${inr(month.expense)} out vs ${inr(month.income)} in this month.` });
  }
  for (const [a, bb] of findDuplicateCharges(added.length ? next.transactions : [], 2)) {
    if (added.some((t) => t.id === bb.id)) out.push({ key: `dup-${bb.id}`, title: `Possible double charge: ${inr(bb.amount)}`, body: `${bb.merchant} charged twice within minutes (${new Date(a.date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}). Check with ${bb.bank} if you paid only once.` });
  }
  return out;
}

/** Drop keyed alerts that were already sent; returns the updated log. */
export function onlyNew(alerts: Alert[], log: Record<string, number>): { alerts: Alert[]; log: Record<string, number> } {
  const next = { ...log };
  const fresh = alerts.filter((a) => {
    if (!a.key) return true;
    if (next[a.key]) return false;
    next[a.key] = Date.now();
    return true;
  });
  return { alerts: fresh, log: next };
}
