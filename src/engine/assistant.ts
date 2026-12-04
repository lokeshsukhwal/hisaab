// "Ask Hisaab" — answers money questions in plain English, fully on-device.
// e.g. "How much did I spend on food last month?", "Can I afford ₹8,000 this week?",
//      "Compare this month with last month", "How many times did I order Swiggy in October?"

import { categoryMeta, CATEGORIES } from './categories';
import { accountsSummary, buildInsights, findRecurring, inr, isExpense, isIncome, monthBounds, safeToSpendPerDay, summarize } from './insights';
import { periodWindow, type Period } from './periods';
import type { CategoryId, Persona, Transaction } from './types';
import type { Upcoming } from './upcoming';
import { avgMonthlyExpense, investPlan, OPTIONS, RATES_AS_OF, sipFutureValue, tax80C } from './wealth';

export interface AskContext {
  now: number;
  persona: Persona;
  budgets: Partial<Record<CategoryId, number>>;
  savingsGoalPct: number;
  upcoming?: Upcoming[];
}

export interface Answer {
  text: string;
  figures?: { label: string; value: string; tone?: 'in' | 'out' | 'neutral' }[];
  items?: { title: string; sub: string; amount: number; type: 'debit' | 'credit' }[];
  followUps?: string[];
}

export const SUGGESTED_QUESTIONS = [
  'How much did I spend this month?',
  'Where does most of my money go?',
  'How much did I spend on food last month?',
  'Compare this month with last month',
  'Can I afford ₹5,000 this week?',
  'What are my subscriptions?',
  'How much did I earn this year?',
  'Biggest expenses this quarter',
  'Any bills coming up?',
  'How can I save more?',
  'Where should I invest my money?',
  'If I invest ₹5,000 a month for 10 years?',
  'How much emergency fund do I need?',
  'How much 80C tax saving is left?',
];

const SYNONYMS: Partial<Record<CategoryId, string[]>> = {
  groceries: ['grocery', 'groceries', 'kirana', 'vegetable', 'sabzi', 'blinkit', 'zepto', 'instamart', 'dmart', 'bigbasket'],
  dairy: ['milk', 'dairy', 'doodh'],
  food: ['food', 'eating out', 'restaurant', 'dining', 'order', 'delivery', 'swiggy', 'zomato', 'lunch', 'dinner', 'coffee'],
  shopping: ['shopping', 'clothes', 'amazon', 'flipkart', 'myntra'],
  transport: ['transport', 'cab', 'uber', 'ola', 'auto', 'metro', 'commute', 'rapido', 'travel to work'],
  fuel: ['fuel', 'petrol', 'diesel', 'cng'],
  bills: ['bill', 'bills', 'electricity', 'recharge', 'mobile', 'internet', 'wifi', 'broadband', 'gas'],
  rent: ['rent'],
  entertainment: ['entertainment', 'movie', 'movies', 'netflix', 'ott', 'spotify'],
  health: ['health', 'medicine', 'medical', 'doctor', 'pharmacy', 'gym', 'hospital'],
  education: ['education', 'fees', 'course', 'tuition', 'books'],
  travel: ['trip', 'flight', 'hotel', 'vacation', 'holiday', 'train'],
  personal_care: ['salon', 'haircut', 'beauty', 'grooming'],
  emi: ['emi', 'loan'],
  investment: ['sip', 'invest', 'investment', 'mutual fund', 'stocks', 'shares'],
  insurance: ['insurance', 'premium', 'lic'],
  cash_withdrawal: ['atm', 'cash withdrawal', 'cash'],
  transfer_out: ['friends', 'people', 'family'],
  salary: ['salary'],
  refund: ['refund', 'refunds'],
  cashback: ['cashback'],
};

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

interface Range { from: number; to: number; label: string; period?: Period; offset?: number }

function parseRange(q: string, now: number): Range | undefined {
  const w = (p: Period, o: number, label?: string): Range => { const x = periodWindow(p, now, o); return { from: x.from, to: x.to, label: label ?? x.label.toLowerCase(), period: p, offset: o }; };
  if (/\btoday\b/.test(q)) return w('day', 0, 'today');
  if (/\byesterday\b/.test(q)) return w('day', -1, 'yesterday');
  if (/\b(this|current) week\b/.test(q)) return w('week', 0, 'this week');
  if (/\b(last|previous) week\b/.test(q)) return w('week', -1, 'last week');
  if (/\b(last|previous) month\b/.test(q)) return w('month', -1, 'last month');
  if (/\b(this|current) quarter\b/.test(q)) return w('quarter', 0, 'this quarter');
  if (/\b(last|previous) quarter\b/.test(q)) return w('quarter', -1, 'last quarter');
  if (/\b(this|current) year\b/.test(q)) return w('year', 0, 'this year');
  if (/\b(last|previous) year\b/.test(q)) return w('year', -1, 'last year');
  let m = q.match(/\b(?:last|past)\s+(\d{1,3})\s+(day|week|month)s?\b/);
  if (m) {
    const n = +m[1];
    const days = m[2] === 'day' ? n : m[2] === 'week' ? n * 7 : n * 30;
    return { from: now - days * 86400e3, to: now, label: `the last ${n} ${m[2]}${n > 1 ? 's' : ''}` };
  }
  m = q.match(new RegExp(`\\b(${MONTHS.join('|')}|${MONTHS.map((x) => x.slice(0, 3)).join('|')})\\b(?:\\s+(\\d{4}))?`));
  if (m) {
    const mi = MONTHS.findIndex((x) => x.startsWith(m![1].slice(0, 3)));
    const cur = new Date(now);
    let y = m[2] ? +m[2] : cur.getFullYear();
    if (!m[2] && mi > cur.getMonth()) y -= 1;
    const from = new Date(y, mi, 1).getTime();
    return { from, to: new Date(y, mi + 1, 1).getTime() - 1, label: `${MONTHS[mi][0].toUpperCase()}${MONTHS[mi].slice(1)} ${y}` };
  }
  m = q.match(/\b(20\d{2})\b/);
  if (m) return { from: new Date(+m[1], 0, 1).getTime(), to: new Date(+m[1] + 1, 0, 1).getTime() - 1, label: m[1] };
  if (/\b(this|current) month\b|\bso far\b/.test(q)) return w('month', 0, 'this month');
  return undefined;
}

function findCategory(q: string): CategoryId | undefined {
  for (const [id, words] of Object.entries(SYNONYMS) as [CategoryId, string[]][]) {
    if (words.some((wd) => new RegExp(`\\b${wd}\\b`).test(q))) return id;
  }
  for (const c of CATEGORIES) if (q.includes(c.label.toLowerCase())) return c.id;
  return undefined;
}

function findMerchant(q: string, txns: Transaction[]): string | undefined {
  const names = new Map<string, number>();
  for (const t of txns) if (t.merchant && !/qr merchant/i.test(t.merchant)) names.set(t.merchant, (names.get(t.merchant) ?? 0) + 1);
  const sorted = [...names.entries()].sort((a, b) => b[1] - a[1]);
  for (const [name] of sorted) {
    const key = name.toLowerCase().split(/\s+/)[0];
    if (key.length >= 3 && new RegExp(`\\b${key.replace(/[^a-z0-9]/g, '')}\\b`).test(q)) return name;
  }
  return undefined;
}

const amountIn = (q: string) => {
  const m = q.match(/(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*(?:\.\d+)?)\s*(k|thousand|lakh|l)?\b/);
  if (!m) return undefined;
  let n = parseFloat(m[1].replace(/,/g, ''));
  if (m[2] === 'k' || m[2] === 'thousand') n *= 1000;
  if (m[2] === 'lakh' || m[2] === 'l') n *= 100000;
  return n;
};

const within = (t: Transaction[], r: Range) => t.filter((x) => x.date >= r.from && x.date <= r.to);
const pct = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : 0);

export function ask(question: string, txns: Transaction[], ctx: AskContext): Answer {
  const q = question.toLowerCase().replace(/[?!.]/g, ' ').replace(/\s+/g, ' ').trim();
  const now = ctx.now;
  const explicit = parseRange(q, now);
  const range: Range = explicit ?? (() => { const b = monthBounds(now); return { from: b.from, to: b.to, label: 'this month', period: 'month' as Period, offset: 0 }; })();
  const cat = findCategory(q);
  const merchant = findMerchant(q, txns);
  const inR = within(txns, range);

  if (!txns.length) return { text: 'I don\'t see any transactions yet. Once your bank SMS or UPI notifications come in, ask me anything about your money.' };

  // ---- upcoming bills ----
  if (/\b(upcoming|coming up|due|pay next|next bill|bills? coming)\b/.test(q)) {
    const up = (ctx.upcoming ?? []).filter((u) => u.dueDate >= now - 86400e3).sort((a, b) => a.dueDate - b.dueDate);
    if (!up.length) return { text: 'No upcoming bills or auto-debits found in your messages right now.' };
    const total = up.reduce((s, u) => s + u.amount, 0);
    return {
      text: `${up.length} payment${up.length > 1 ? 's' : ''} coming up, ${inr(total)} in total. The next one is ${up[0].name} on ${new Date(up[0].dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}.`,
      items: up.map((u) => ({ title: u.name, sub: `Due ${new Date(u.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}${u.minDue ? ` · min ${inr(u.minDue)}` : ''}`, amount: u.amount, type: 'debit' })),
    };
  }

  // ---- investing ----
  const bankBal = accountsSummary(txns).filter((a) => a.kind === 'bank' && a.balance !== undefined).reduce((s, a) => s + (a.balance ?? 0), 0);
  const cardDue = (ctx.upcoming ?? []).filter((u) => u.kind === 'card_due' && u.dueDate > now - 86400e3).reduce((s, u) => s + u.amount, 0);

  const sipM = q.match(/(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*)\s*(k|thousand)?\s*(?:a|per|every|\/)?\s*month(?:ly)?[^0-9]*?(?:for\s*)?([0-9]{1,2})\s*(?:years?|yrs?)/) ?? q.match(/sip of\s*(?:₹|rs\.?)?\s*([0-9][0-9,]*)\s*(k)?[^0-9]*([0-9]{1,2})\s*(?:years?|yrs?)/);
  if (sipM) {
    let monthly = parseFloat(sipM[1].replace(/,/g, ''));
    if (sipM[2]) monthly *= 1000;
    const years = +sipM[3];
    const rateM = q.match(/([0-9]{1,2}(?:\.[0-9])?)\s*%/);
    const rates = rateM ? [parseFloat(rateM[1]) / 100] : [0.07, 0.11, 0.13];
    const rows = rates.map((r) => ({ r, ...sipFutureValue(monthly, years, r) }));
    return {
      text: `Investing ${inr(monthly)} a month for ${years} years means putting in ${inr(rows[0].invested)}. ${rows.map((x) => `At ${Math.round(x.r * 1000) / 10}% a year it could become about ${inr(x.value)}`).join('; ')}. Equity returns go up and down — these are estimates, not promises.`,
      figures: rows.map((x) => ({ label: `At ${Math.round(x.r * 1000) / 10}%`, value: inr(x.value), tone: 'in' as const })),
    };
  }

  if (/emergency fund|rainy day|safety net/.test(q)) {
    const exp = avgMonthlyExpense(txns, now);
    const months = ctx.persona === 'business' || ctx.persona === 'farmer' ? 9 : 6;
    const target = exp * months;
    return {
      text: `Aim for ${months} months of expenses — about ${inr(target)} based on your average spend of ${inr(exp)} a month. Your banks show about ${inr(bankBal)} right now${bankBal >= target ? ', so you are covered 👍' : `, so you're ${inr(target - bankBal)} short`}. Keep it in a liquid fund or sweep FD so you can withdraw within a day.`,
      figures: [{ label: 'Target', value: inr(target) }, { label: 'You have', value: inr(bankBal), tone: bankBal >= target ? 'in' : 'out' }],
    };
  }

  if (/\b80c\b|tax sav|save tax|tax deduction|elss/.test(q)) {
    const t = tax80C(txns, now);
    return {
      text: `${t.fy}: Hisaab found ${inr(t.used)} of 80C investments (ELSS, PPF, life insurance, NSC) in your payments, so up to ${inr(t.left)} is left of the ₹1.5 lakh limit. 80C only helps if you file under the old tax regime.`,
      items: OPTIONS.tax.map((o) => ({ title: o.name, sub: `${o.returns} · ${o.horizon}`, amount: 0, type: 'credit' as const })),
    };
  }

  if (/\b(invest|investing|investment|where (should|can|do) i (put|keep|park)|grow my money|better returns?|more returns?|high(er)? returns?|mutual funds?|which fund|fd or|ppf)\b/.test(q)) {
    const plan = investPlan(txns, bankBal, ctx.persona, cardDue, now);
    const horizon = /short|1 year|one year|few months|soon/.test(q) ? 'medium' : /safe|no risk|guaranteed|secure/.test(q) ? 'safe' : 'growth';
    return {
      text: `You have about ${inr(plan.monthlySurplus)} left over in a typical month. Here's the order I'd follow: ${plan.steps.map((s, i) => `${i + 1}) ${s.title}`).join('; ')}. Options for the money you invest are below (returns as of ${RATES_AS_OF}; market-linked returns are not guaranteed). This is general guidance — for big decisions talk to a SEBI-registered adviser.`,
      items: OPTIONS[horizon].map((o) => ({ title: `${o.name} · ${o.risk} risk`, sub: `${o.returns} · ${o.horizon} — ${o.why}`, amount: 0, type: 'credit' as const })),
      followUps: ['If I invest ₹5,000 a month for 10 years?', 'How much emergency fund do I need?'],
    };
  }

  // ---- affordability ----
  if (/\bafford\b|can i (buy|spend|pay)/.test(q)) {
    const want = amountIn(q.replace(/\b(20\d{2})\b/, ''));
    const s = safeToSpendPerDay(txns, now, ctx.savingsGoalPct);
    if (!want) return { text: `You can spend about ${inr(s.perDay)} a day for the next ${s.daysLeft} days and still save ${Math.round(ctx.savingsGoalPct * 100)}%.` };
    const ok = want <= s.budgetLeft;
    const days = s.perDay > 0 ? Math.ceil(want / s.perDay) : Infinity;
    return {
      text: ok
        ? `Yes. ${inr(want)} fits: you have about ${inr(s.budgetLeft)} left this month after keeping ${Math.round(ctx.savingsGoalPct * 100)}% as savings. It uses roughly ${days} day${days > 1 ? 's' : ''} of your daily allowance.`
        : `Not comfortably. You have about ${inr(Math.max(0, s.budgetLeft))} left this month if you want to save ${Math.round(ctx.savingsGoalPct * 100)}%. Spending ${inr(want)} would dip into savings by ${inr(want - Math.max(0, s.budgetLeft))}.`,
      figures: [
        { label: 'Left this month', value: inr(Math.max(0, s.budgetLeft)), tone: ok ? 'in' : 'out' },
        { label: 'Safe per day', value: inr(s.perDay) },
      ],
    };
  }

  // ---- comparison ----
  if (/\bcompar|\bvs\b|versus|than (last|previous)/.test(q)) {
    const p = range.period ?? 'month';
    const o = range.offset ?? 0;
    const a = periodWindow(p, now, o), b = periodWindow(p, now, o - 1);
    const filt = (t: Transaction[]) => (cat ? t.filter((x) => x.category === cat) : t);
    const sa = summarize(filt(within(txns, { ...a })));
    const sb = summarize(filt(within(txns, { ...b })));
    const d = pct(sa.expense, sb.expense);
    const what = cat ? categoryMeta(cat).label.toLowerCase() : 'spending';
    const lines = summarize(within(txns, a)).byCategory.slice(0, 5).map((c) => {
      const prev = summarize(within(txns, b)).byCategory.find((x) => x.key === c.key)?.amount ?? 0;
      return { title: c.label, sub: prev ? `${pct(c.amount, prev) >= 0 ? '+' : ''}${pct(c.amount, prev)}% vs ${inr(prev)}` : 'new', amount: c.amount, type: 'debit' as const };
    });
    return {
      text: `${a.label}: ${inr(sa.expense)} ${what} vs ${inr(sb.expense)} in ${b.label.toLowerCase()} — ${d === 0 ? 'about the same' : `${Math.abs(d)}% ${d > 0 ? 'more' : 'less'}`}.${!cat && sa.income + sb.income > 0 ? ` Income: ${inr(sa.income)} vs ${inr(sb.income)}.` : ''}`,
      figures: [
        { label: a.label, value: inr(sa.expense), tone: 'out' },
        { label: b.label, value: inr(sb.expense), tone: 'neutral' },
      ],
      items: cat ? undefined : lines,
    };
  }

  // ---- balance ----
  if (/\bbalance\b|how much (money )?(do i have|is in)/.test(q)) {
    const acc = accountsSummary(txns).filter((a) => a.balance !== undefined && a.kind === 'bank');
    if (!acc.length) return { text: 'Your banks haven\'t sent a balance in any SMS yet, so I can\'t tell the current balance.' };
    const total = acc.reduce((s, a) => s + (a.balance ?? 0), 0);
    return {
      text: `Across ${acc.length} account${acc.length > 1 ? 's' : ''}, your last known balance is ${inr(total)}.`,
      items: acc.map((a) => ({ title: `${a.bank}${a.last4 ? ' ••' + a.last4 : ''}`, sub: `as of ${new Date(a.balanceAt!).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`, amount: a.balance!, type: 'credit' })),
    };
  }

  // ---- subscriptions ----
  if (/subscription|recurring|auto ?pay|every month|monthly payments/.test(q)) {
    const rec = findRecurring(txns);
    if (!rec.length) return { text: 'I haven\'t spotted recurring payments yet — I need at least two months of history.' };
    const total = rec.reduce((s, r) => s + r.avgAmount, 0);
    return {
      text: `${rec.length} payments repeat every month, about ${inr(total)}/month (${inr(total * 12)} a year).`,
      items: rec.map((r) => ({ title: r.name, sub: `${categoryMeta(r.category).label} · ${r.months} months`, amount: r.avgAmount, type: 'debit' })),
    };
  }

  // ---- savings advice ----
  if (/\b(tip|advice|suggest|how (can|do|should) i save|save more|help me save|reduce)\b/.test(q)) {
    const ins = buildInsights(txns, ctx.persona, now).filter((i) => i.tone !== 'good');
    const cur = summarize(within(txns, periodWindow('month', now, 0)));
    const wants = cur.byCategory.filter((c) => ['food', 'shopping', 'entertainment', 'other_expense', 'transfer_out', 'travel'].includes(c.key)).slice(0, 2);
    const cut = wants.reduce((s, c) => s + c.amount * 0.25, 0);
    return {
      text: `${wants.length ? `Cutting ${wants.map((w) => w.label.toLowerCase()).join(' and ')} by a quarter would save about ${inr(cut)} this month. ` : ''}${ins.slice(0, 2).map((i) => `${i.title}. ${i.body}`).join(' ')}`,
    };
  }

  // ---- savings ----
  if (/\b(save|saved|saving|savings|left over|net)\b/.test(q)) {
    const s = summarize(inR);
    return {
      text: s.income > 0 ? `You kept ${inr(s.net)} of ${inr(s.income)} earned ${range.label} — a ${Math.round(s.savingsRate * 100)}% savings rate.` : `No income recorded ${range.label}; you spent ${inr(s.expense)}.`,
      figures: [{ label: 'Earned', value: inr(s.income), tone: 'in' }, { label: 'Spent', value: inr(s.expense), tone: 'out' }, { label: 'Saved', value: inr(s.net), tone: s.net >= 0 ? 'in' : 'out' }],
    };
  }

  // ---- income ----
  if (/\b(earn|earned|income|salary|received|got paid|credited|came in)\b/.test(q)) {
    let list = inR.filter(isIncome);
    if (cat && categoryMeta(cat).kind === 'income') list = list.filter((t) => t.category === cat);
    if (merchant) list = list.filter((t) => t.merchant === merchant);
    const s = summarize(list);
    return {
      text: `You received ${inr(s.income)} ${range.label}${merchant ? ` from ${merchant}` : ''}.`,
      items: s.incomeByCategory.map((c) => ({ title: c.label, sub: `${c.count} credit${c.count > 1 ? 's' : ''}`, amount: c.amount, type: 'credit' })),
    };
  }

  let spend = inR.filter(isExpense);
  if (cat) spend = spend.filter((t) => t.category === cat);
  if (merchant) spend = spend.filter((t) => t.merchant === merchant);
  const total = spend.reduce((s, t) => s + t.amount, 0);
  const subject = merchant ? `at ${merchant}` : cat ? `on ${categoryMeta(cat).label.toLowerCase()}` : '';

  // ---- count ----
  if (/how many (times|orders|payments)|how often|\bcount\b/.test(q)) {
    return { text: `${spend.length} payment${spend.length === 1 ? '' : 's'} ${subject} ${range.label}, ${inr(total)} in total${spend.length ? ` (avg ${inr(total / spend.length)})` : ''}.` };
  }

  // ---- biggest ----
  if (/biggest|largest|highest|most expensive|top (spend|expense|payment)s?|big (spend|expense)s?/.test(q)) {
    const top = [...spend].sort((a, b) => b.amount - a.amount).slice(0, 5);
    if (!top.length) return { text: `No spending ${subject} ${range.label}.` };
    return {
      text: `Your biggest ${top.length > 1 ? `${top.length} expenses` : 'expense'} ${range.label}${subject ? ' ' + subject : ''}: ${top[0].merchant ?? categoryMeta(top[0].category).label} at ${inr(top[0].amount)} tops the list.`,
      items: top.map((t) => ({ title: t.merchant ?? categoryMeta(t.category).label, sub: `${categoryMeta(t.category).label} · ${new Date(t.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`, amount: t.amount, type: 'debit' })),
    };
  }

  // ---- forecast ----
  if (/month end|forecast|end of (the )?month|on track|projection|will i/.test(q)) {
    const b = monthBounds(now);
    const s = summarize(within(txns, { from: b.from, to: b.to, label: '' }));
    const day = new Date(now).getDate();
    const dim = new Date(new Date(now).getFullYear(), new Date(now).getMonth() + 1, 0).getDate();
    const proj = (s.expense / Math.max(1, day)) * dim;
    return { text: `At your current pace you'll spend about ${inr(proj)} this month${s.income ? `, leaving roughly ${inr(s.income - proj)} of ${inr(s.income)} income` : ''}.` };
  }

  // ---- where / breakdown ----
  if (!cat && !merchant && /where|most on|breakdown|categor|split|go(es)? (to|on)/.test(q)) {
    const s = summarize(inR);
    const top = s.byCategory.slice(0, 6);
    return {
      text: top.length ? `${range.label[0].toUpperCase() + range.label.slice(1)}, most of your money went to ${top[0].label.toLowerCase()} (${Math.round((top[0].amount / Math.max(1, s.expense)) * 100)}% of ${inr(s.expense)}).` : `No spending ${range.label}.`,
      items: top.map((c) => ({ title: `${c.emoji} ${c.label}`, sub: `${c.count} payment${c.count > 1 ? 's' : ''} · ${Math.round((c.amount / Math.max(1, s.expense)) * 100)}%`, amount: c.amount, type: 'debit' })),
    };
  }

  // ---- budget ----
  if (/budget/.test(q)) {
    const s = summarize(within(txns, periodWindow('month', now, 0)));
    const rows = Object.entries(ctx.budgets).map(([k, lim]) => ({ k: k as CategoryId, lim: lim!, spent: s.byCategory.find((c) => c.key === k)?.amount ?? 0 }));
    if (!rows.length) return { text: 'You haven\'t set any budgets yet. Set them from Settings → Monthly budgets.' };
    const over = rows.filter((r) => r.spent > r.lim);
    return {
      text: over.length ? `${over.length} budget${over.length > 1 ? 's are' : ' is'} over: ${over.map((r) => categoryMeta(r.k).label).join(', ')}.` : 'All budgets are on track this month. 👍',
      items: rows.map((r) => ({ title: categoryMeta(r.k).label, sub: `${inr(r.spent)} of ${inr(r.lim)}`, amount: Math.max(0, r.lim - r.spent), type: r.spent > r.lim ? 'debit' : 'credit' })),
    };
  }

  // ---- default: total spend ----
  const recent = [...spend].sort((a, b) => b.date - a.date).slice(0, 5);
  return {
    text: `You spent ${inr(total)} ${subject}${subject ? ' ' : ''}${range.label} across ${spend.length} payment${spend.length === 1 ? '' : 's'}.`,
    figures: [{ label: 'Spent', value: inr(total), tone: 'out' }, { label: 'Payments', value: String(spend.length) }],
    items: recent.map((t) => ({ title: t.merchant ?? categoryMeta(t.category).label, sub: `${categoryMeta(t.category).label} · ${new Date(t.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`, amount: t.amount, type: 'debit' })),
    followUps: cat || merchant ? ['Compare with last month', 'Biggest expenses this month'] : ['Where does most of my money go?', 'Compare this month with last month'],
  };
}
