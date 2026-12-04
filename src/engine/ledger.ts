// Turning parsed messages into a clean ledger: categorise, merge the same payment seen
// from several sources (SMS + UPI-app notification + statement), and spot own-account transfers.

import { categorize, type UserRules } from './categorizer';
import { looksFinancial, parseSms } from './parser';
import type { ParsedSms, SmsInput, Transaction } from './types';

let counter = 0;
export function newId(): string {
  counter = (counter + 1) % 1e6;
  return `t${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function toTransaction(p: ParsedSms, source: Transaction['source'], rules?: UserRules): Transaction {
  return { ...p, id: newId(), category: categorize(p, rules), source, createdAt: Date.now() };
}

type Dupable = Pick<Transaction, 'type' | 'amount' | 'refNo' | 'accountLast4' | 'date' | 'bankCode'> & { source?: Transaction['source']; accountKind?: Transaction['accountKind'] };

const weakSource = (t: Dupable) => t.source === 'notification' || t.accountKind === 'app';
const dayOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

/** Same real-world payment? */
export function isDuplicate(a: Dupable, b: Dupable): boolean {
  if (a.type !== b.type || Math.abs(a.amount - b.amount) > 0.009) return false;
  if (a.refNo && b.refNo && a.refNo.slice(-8) === b.refNo.slice(-8)) return true;
  // statement rows have no time of day
  if (a.source === 'statement' || b.source === 'statement') {
    const acctOk = !a.accountLast4 || !b.accountLast4 || a.accountLast4 === b.accountLast4;
    return acctOk && dayOf(a.date) === dayOf(b.date);
  }
  // a UPI app notification doesn't know the bank account — match on amount + time
  if (weakSource(a) || weakSource(b)) return Math.abs(a.date - b.date) < 5 * 60e3;
  if (a.refNo && b.refNo) return false;
  const sameAcct = (a.accountLast4 ?? a.bankCode) === (b.accountLast4 ?? b.bankCode);
  return sameAcct && Math.abs(a.date - b.date) < 3 * 60e3;
}

const weakName = (m?: string) => !m || /qr merchant|^\+91/i.test(m);

/** Combine two records of one payment, keeping the best of each. */
export function mergePair(keep: Transaction, other: Transaction, rules?: UserRules): Transaction {
  // bank SMS/statement knows the account; notification knows the real shop name
  const primary = weakSource(keep) && !weakSource(other) ? { ...other, id: keep.id, createdAt: keep.createdAt } : keep;
  const secondary = primary === keep ? other : keep;
  const merged: Transaction = {
    ...primary,
    merchant: weakName(primary.merchant) && !weakName(secondary.merchant) ? secondary.merchant : primary.merchant,
    viaApp: primary.viaApp ?? secondary.viaApp ?? (secondary.source === 'notification' ? secondary.sender : undefined),
    refNo: primary.refNo ?? secondary.refNo,
    balance: primary.balance ?? secondary.balance,
    note: primary.note ?? secondary.note,
  };
  // re-categorise if the name got better and the user hasn't chosen a category themselves
  if (merged.merchant !== primary.merchant) merged.category = categorize(merged, rules);
  return merged;
}

/**
 * A debit from one of my accounts and a credit of the same amount into another
 * of my accounts within 30 minutes = I moved my own money. It is not spending or income.
 */
export function markSelfTransfers(txns: Transaction[]): Transaction[] {
  const out = txns.map((t) => ({ ...t }));
  const debits = out.filter((t) => t.type === 'debit' && !t.isSelfTransfer && t.accountKind !== 'credit_card' && t.accountKind !== 'app');
  for (const d of debits) {
    const match = out.find(
      (c) =>
        c.type === 'credit' &&
        !c.isSelfTransfer &&
        c.amount === d.amount &&
        Math.abs(c.date - d.date) < 30 * 60e3 &&
        (c.accountLast4 ?? c.bankCode) !== (d.accountLast4 ?? d.bankCode) &&
        c.accountKind !== 'credit_card' &&
        c.accountKind !== 'app' &&
        (!d.refNo || !c.refNo || d.refNo === c.refNo),
    );
    if (match) {
      d.isSelfTransfer = match.isSelfTransfer = true;
      d.category = match.category = 'self_transfer';
    }
  }
  return out;
}

export interface IngestResult {
  added: Transaction[];
  /** existing transactions that got better data (e.g. a shop name from a notification) */
  updated: Transaction[];
  skipped: number;
  duplicates: number;
  /** the full ledger after merging */
  ledger: Transaction[];
}

export function ingestParsed(parsed: ParsedSms[], existing: Transaction[], source: Transaction['source'], rules: UserRules = {}): IngestResult {
  const ledger = [...existing];
  const added: Transaction[] = [];
  const updated: Transaction[] = [];
  let duplicates = 0;
  for (const p of parsed) {
    const t = toTransaction(p, source, rules);
    const i = ledger.findIndex((x) => isDuplicate(x, t));
    if (i === -1) {
      ledger.push(t);
      added.push(t);
      continue;
    }
    duplicates++;
    if (ledger[i].source !== t.source) {
      const merged = mergePair(ledger[i], t, rules);
      if (JSON.stringify(merged) !== JSON.stringify(ledger[i])) {
        ledger[i] = merged;
        updated.push(merged);
      }
    }
  }
  return { added, updated, skipped: 0, duplicates, ledger };
}

/** Parse a batch of SMS and merge into the existing ledger. */
export function ingest(messages: SmsInput[], existing: Transaction[], source: Transaction['source'], rules: UserRules = {}): IngestResult {
  const parsed: ParsedSms[] = [];
  let skipped = 0;
  for (const m of messages) {
    if (!looksFinancial(m.body)) { skipped++; continue; }
    const r = parseSms(m);
    if (!r.ok) { skipped++; continue; }
    parsed.push(r.data);
  }
  const res = ingestParsed(parsed, existing, source, rules);
  return { ...res, skipped };
}
