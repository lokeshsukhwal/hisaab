// App state that lives on the device. Plain functions so the background task
// (which runs without any React screen) can use the same code as the UI.

import {
  categorize,
  ingest,
  ingestParsed,
  markSelfTransfers,
  merchantKey,
  parseNotification,
  parseUpcoming,
  type AppNotification,
  type CategoryId,
  type ParsedSms,
  type Persona,
  type SmsInput,
  type Transaction,
  type Upcoming,
  type UserRules,
  type Goal,
  type Holding,
} from '@/engine';

import { loadJSON, saveJSON } from './storage';

export interface Profile {
  id: string;
  email?: string;
  name?: string;
  avatar?: string;
  provider: 'google' | 'github' | 'apple' | 'email' | 'guest';
}

export interface AppState {
  version: 2;
  onboarded: boolean;
  persona: Persona;
  name: string;
  profile?: Profile;
  transactions: Transaction[];
  upcoming: Upcoming[];
  rules: UserRules; // merchantKey -> category the user picked
  budgets: Partial<Record<CategoryId, number>>; // monthly limits
  savingsGoalPct: number; // 0..1
  lastSmsSync: number; // epoch ms of the newest SMS already read
  lastCloudSync?: number;
  appLock: boolean;
  smartAlerts: boolean;
  hideAmounts: boolean;
  assets: Holding[];
  liabilities: Holding[];
  goals: Goal[];
  alertLog: Record<string, number>;
  /** cloud backup is end-to-end encrypted with a passphrase only the user knows */
  backupKeySet?: boolean;
}

export const EMPTY_STATE: AppState = {
  version: 2,
  onboarded: false,
  persona: 'salaried',
  name: '',
  transactions: [],
  upcoming: [],
  rules: {},
  budgets: {},
  savingsGoalPct: 0.2,
  lastSmsSync: 0,
  appLock: false,
  smartAlerts: true,
  hideAmounts: false,
  assets: [],
  liabilities: [],
  goals: [],
  alertLog: {},
};

const KEY = 'hisaab.state.v1';

export async function loadState(): Promise<AppState> {
  const s = await loadJSON<Partial<AppState>>(KEY, EMPTY_STATE);
  return { ...EMPTY_STATE, ...s, version: 2, upcoming: s.upcoming ?? [], assets: s.assets ?? [], liabilities: s.liabilities ?? [], goals: s.goals ?? [], alertLog: s.alertLog ?? {} };
}

export async function saveState(s: AppState): Promise<void> {
  await saveJSON(KEY, s);
}

export interface AddResult { state: AppState; added: Transaction[]; updated: Transaction[]; newUpcoming: Upcoming[] }

function finish(state: AppState, ledger: Transaction[]): Transaction[] {
  return markSelfTransfers(ledger).sort((a, b) => b.date - a.date);
}

function mergeUpcoming(state: AppState, found: Upcoming[]): { list: Upcoming[]; fresh: Upcoming[] } {
  const now = Date.now();
  const known = new Set(state.upcoming.map((u) => u.id));
  const fresh = found.filter((u) => !known.has(u.id));
  // keep anything due in the last 3 days or later; drop older
  const list = [...state.upcoming, ...fresh].filter((u) => u.dueDate > now - 3 * 86400e3).sort((a, b) => a.dueDate - b.dueDate);
  return { list, fresh };
}

/** Add SMS (from inbox, live receiver, iPhone Shortcut or paste) to the ledger. */
export function addSms(state: AppState, messages: SmsInput[], source: Transaction['source']): AddResult {
  const r = ingest(messages, state.transactions, source, state.rules);
  const up = mergeUpcoming(state, messages.map((m) => parseUpcoming(m.body, m.sender, m.receivedAt)).filter((u): u is Upcoming => !!u));
  const changed = r.added.length || r.updated.length || up.fresh.length;
  if (!changed) return { state, added: [], updated: [], newUpcoming: [] };
  const newest = Math.max(state.lastSmsSync, ...messages.map((m) => m.receivedAt ?? 0));
  return {
    state: { ...state, transactions: finish(state, r.ledger), upcoming: up.list, lastSmsSync: source === 'sms' ? newest : state.lastSmsSync },
    added: r.added,
    updated: r.updated,
    newUpcoming: up.fresh,
  };
}

export function addNotifications(state: AppState, items: AppNotification[]): AddResult {
  const parsed = items.map(parseNotification).filter((p): p is ParsedSms => !!p);
  return addParsed(state, parsed, 'notification');
}

export function addParsed(state: AppState, parsed: ParsedSms[], source: Transaction['source']): AddResult {
  if (!parsed.length) return { state, added: [], updated: [], newUpcoming: [] };
  const r = ingestParsed(parsed, state.transactions, source, state.rules);
  if (!r.added.length && !r.updated.length) return { state, added: [], updated: [], newUpcoming: [] };
  return { state: { ...state, transactions: finish(state, r.ledger) }, added: r.added, updated: r.updated, newUpcoming: [] };
}

/** User re-categorised one transaction: remember it and fix every similar one. */
export function recategorize(state: AppState, id: string, category: CategoryId, applyToSimilar = true): AppState {
  const t = state.transactions.find((x) => x.id === id);
  if (!t) return state;
  const key = merchantKey(t);
  const rules = applyToSimilar && key ? { ...state.rules, [key]: category } : state.rules;
  const transactions = state.transactions.map((x) => {
    if (x.id === id) return { ...x, category };
    if (applyToSimilar && key && merchantKey(x) === key && x.type === t.type && !x.isSelfTransfer) return { ...x, category };
    return x;
  });
  return { ...state, rules, transactions };
}

/** Re-run the categoriser over everything (after the dictionary or rules change). */
export function recategorizeAll(state: AppState): AppState {
  return {
    ...state,
    transactions: state.transactions.map((t) => (t.isSelfTransfer ? t : { ...t, category: categorize(t, state.rules) })),
  };
}
