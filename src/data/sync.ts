// Pulls everything new from the phone: SMS inbox + captured UPI-app notifications.
import { drainNotifications } from '../../modules/payment-notifications';
import { readInbox } from '../../modules/sms-reader';

import { addNotifications, addSms, type AppState } from './store';
import type { Transaction, Upcoming } from '@/engine';

const ONE_YEAR = 365 * 86400e3;

export interface SyncResult { state: AppState; added: Transaction[]; newUpcoming: Upcoming[] }

export async function syncAll(state: AppState, full = false): Promise<SyncResult> {
  let s = state;
  const added: Transaction[] = [];
  const newUpcoming: Upcoming[] = [];

  // 1. SMS inbox — first run (or "re-scan"): one year back; later: only newer messages
  const since = full || !s.lastSmsSync ? Date.now() - ONE_YEAR : s.lastSmsSync - 5 * 60e3;
  const msgs = await readInbox(since, 20000).catch(() => []);
  if (msgs.length) {
    const r = addSms(s, msgs, 'sms');
    s = { ...r.state, lastSmsSync: Math.max(s.lastSmsSync, ...msgs.map((m) => m.receivedAt)) };
    added.push(...r.added);
    newUpcoming.push(...r.newUpcoming);
  }

  // 2. UPI app / bank app notifications captured while we were away
  const notes = await drainNotifications().catch(() => []);
  if (notes.length) {
    const r = addNotifications(s, notes);
    s = r.state;
    added.push(...r.added);
  }
  return { state: s, added, newUpcoming };
}
