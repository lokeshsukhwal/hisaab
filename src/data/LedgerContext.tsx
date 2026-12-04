import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState, Platform } from 'react-native';

import type { CategoryId, ParsedSms, SmsInput, Transaction } from '@/engine';
import { newId } from '@/engine';
import { addPaymentListener, isNotificationCaptureAvailable } from '../../modules/payment-notifications';
import { addSmsListener, isSmsReaderAvailable } from '../../modules/sms-reader';

import { computeAlerts, onlyNew } from './alertRules';
import { sendAlerts } from './alerts';
import { completeFromParams, currentProfile, fetchEnvelope, hasBackupKey, isCloudConfigured, mergeSnapshot, pushBackup, sendEmailCode, setPassphrase, signInWithProvider, signOut as cloudSignOut, supabase, verifyEmailCode, type Provider } from './cloud';
import type { Envelope } from './secureCrypto';
import type { Profile } from './store';
import { generateDemoSms } from './demo';
import { addNotifications, addParsed, addSms, EMPTY_STATE, loadState, recategorize, saveState, type AddResult, type AppState } from './store';
import { syncAll } from './sync';

interface Ctx {
  ready: boolean;
  state: AppState;
  smsAvailable: boolean;
  notificationsAvailable: boolean;
  cloudConfigured: boolean;
  syncing: boolean;
  backingUp: boolean;
  addMessages(msgs: SmsInput[], source: Transaction['source']): Promise<Transaction[]>;
  addStatement(rows: ParsedSms[]): Promise<Transaction[]>;
  addManual(t: Omit<Transaction, 'id' | 'createdAt' | 'raw' | 'bank' | 'bankCode' | 'channel'> & { bank?: string }): Promise<void>;
  setCategory(id: string, category: CategoryId, applyToSimilar?: boolean): void;
  updateTxn(id: string, patch: Partial<Transaction>): void;
  deleteTxn(id: string): void;
  update(patch: Partial<AppState>): void;
  syncNow(full?: boolean): Promise<number>;
  loadDemo(): Promise<void>;
  resetAll(): Promise<void>;
  signIn(p: Provider): Promise<void>;
  sendEmail(email: string): Promise<void>;
  verifyEmail(email: string, code: string): Promise<void>;
  completeAuth(params: Record<string, string | undefined>): Promise<void>;
  /** 'create' = first backup on this account, 'unlock' = a backup exists and needs the passphrase */
  passphraseNeeded: 'create' | 'unlock' | null;
  setBackupPassphrase(pass: string): Promise<void>;
  skipBackupSetup(): void;
  startBackupSetup(): Promise<void>;
  continueAsGuest(): void;
  signOut(): Promise<void>;
  backupNow(): Promise<void>;
}

const LedgerContext = createContext<Ctx | null>(null);

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(EMPTY_STATE);
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [passphraseNeeded, setPassphraseNeeded] = useState<'create' | 'unlock' | null>(null);
  const envelope = useRef<Envelope | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const backupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleBackup = useCallback(() => {
    const s = stateRef.current;
    if (!isCloudConfigured || !s.profile || s.profile.provider === 'guest' || !s.backupKeySet) return;
    if (backupTimer.current) clearTimeout(backupTimer.current);
    backupTimer.current = setTimeout(() => {
      pushBackup(stateRef.current).then((at) => {
        const next = { ...stateRef.current, lastCloudSync: at };
        stateRef.current = next;
        setState(next);
        saveState(next).catch(() => {});
      }).catch(() => {});
    }, 8000);
  }, []);

  const commit = useCallback((next: AppState) => {
    stateRef.current = next;
    setState(next);
    saveState(next).catch(() => {});
    scheduleBackup();
  }, [scheduleBackup]);

  /** Apply an ingest result and fire smart alerts. */
  const apply = useCallback((prev: AppState, r: AddResult) => {
    if (r.state === prev) return;
    if (prev.smartAlerts && prev.onboarded) {
      const { alerts, log } = onlyNew(computeAlerts(prev, r.state, r.added, r.newUpcoming), r.state.alertLog);
      commit({ ...r.state, alertLog: log });
      sendAlerts(alerts).catch(() => {});
    } else {
      commit(r.state);
    }
  }, [commit]);

  useEffect(() => {
    loadState().then((s) => {
      stateRef.current = s;
      setState(s);
      setReady(true);
    });
  }, []);

  const syncNow = useCallback(async (full = false) => {
    if (!isSmsReaderAvailable && !isNotificationCaptureAvailable) return 0;
    setSyncing(true);
    try {
      const prev = stateRef.current;
      const r = await syncAll(prev, full);
      apply(prev, { state: r.state, added: r.added, updated: [], newUpcoming: r.newUpcoming });
      return r.added.length;
    } finally {
      setSyncing(false);
    }
  }, [apply]);

  // Android: pull new SMS + notifications on open / resume, and listen live while open.
  useEffect(() => {
    if (!ready || !state.onboarded || Platform.OS !== 'android') return;
    syncNow().catch(() => {});
    const appSub = RNAppState.addEventListener('change', (s) => { if (s === 'active') syncNow().catch(() => {}); });
    const smsSub = addSmsListener((sms) => { const prev = stateRef.current; apply(prev, addSms(prev, [sms], 'sms')); });
    const notifSub = addPaymentListener((n) => { const prev = stateRef.current; apply(prev, addNotifications(prev, [n])); });
    return () => { appSub.remove(); smsSub.remove(); notifSub.remove(); };
  }, [ready, state.onboarded, syncNow, apply]);

  // Restore an existing cloud session on start
  useEffect(() => {
    if (!ready || !isCloudConfigured) return;
    const sb = supabase();
    sb?.auth.getSession().then(({ data }) => {
      if (data.session && !stateRef.current.profile) currentProfile().then((profile) => commit({ ...stateRef.current, profile })).catch(() => {});
    });
  }, [ready, commit]);

  /** After any sign-in: remember the profile, then ask for the backup passphrase. */
  const afterSignIn = async (profile: Profile) => {
    commit({ ...stateRef.current, profile, name: stateRef.current.name || profile.name?.split(' ')[0] || '' });
    if (await hasBackupKey()) { commit({ ...stateRef.current, backupKeySet: true }); return; }
    envelope.current = await fetchEnvelope(profile.id).catch(() => null);
    setPassphraseNeeded(envelope.current ? 'unlock' : 'create');
  };

  const value = useMemo<Ctx>(() => ({
    ready,
    state,
    smsAvailable: isSmsReaderAvailable,
    notificationsAvailable: isNotificationCaptureAvailable,
    cloudConfigured: isCloudConfigured,
    syncing,
    backingUp,
    syncNow,
    async addMessages(msgs, source) {
      const prev = stateRef.current;
      const r = addSms(prev, msgs, source);
      apply(prev, r);
      return r.added;
    },
    async addStatement(rows) {
      const prev = stateRef.current;
      const r = addParsed(prev, rows, 'statement');
      apply(prev, r);
      return r.added;
    },
    async addManual(t) {
      const txn: Transaction = {
        ...t,
        bank: t.bank ?? (t.accountKind === 'cash' ? 'Cash' : 'Manual'),
        bankCode: t.accountKind === 'cash' ? 'CASH' : 'MANUAL',
        channel: t.accountKind === 'cash' ? 'Cash' : 'Other',
        raw: '',
        id: newId(),
        createdAt: Date.now(),
      };
      const s = stateRef.current;
      commit({ ...s, transactions: [txn, ...s.transactions].sort((a, b) => b.date - a.date) });
    },
    setCategory(id, category, applyToSimilar = true) {
      commit(recategorize(stateRef.current, id, category, applyToSimilar));
    },
    updateTxn(id, patch) {
      const s = stateRef.current;
      commit({ ...s, transactions: s.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
    },
    deleteTxn(id) {
      const s = stateRef.current;
      commit({ ...s, transactions: s.transactions.filter((t) => t.id !== id) });
    },
    update(patch) {
      commit({ ...stateRef.current, ...patch });
    },
    async loadDemo() {
      const base = { ...stateRef.current, transactions: [], upcoming: [], rules: {} };
      const now = Date.now();
      const r = addSms(base, generateDemoSms(now), 'sms');
      // a few UPI-app notifications that name the real shops behind QR codes
      const notes = r.state.transactions.filter((t) => t.merchant === 'QR Merchant').slice(0, 25).map((t, i) => ({
        pkg: i % 2 ? 'com.phonepe.app' : 'com.google.android.apps.nbu.paisa.user',
        title: i % 2 ? `Paid ₹${t.amount} to ${['Raju Chai Point', 'Auto Rickshaw', 'Shree Sweets', 'Mohan Paan Shop', 'City Xerox'][i % 5]}` : `₹${t.amount} paid to ${['Raju Chai Point', 'Auto Rickshaw', 'Shree Sweets', 'Mohan Paan Shop', 'City Xerox'][i % 5]}`,
        text: 'Payment successful',
        postedAt: t.date + 20e3,
      }));
      const r2 = addNotifications(r.state, notes);
      commit({ ...r2.state, lastSmsSync: stateRef.current.lastSmsSync, budgets: { food: 6000, shopping: 5000, groceries: 7000, transport: 3000, ...stateRef.current.budgets } });
    },
    async resetAll() {
      await cloudSignOut();
      commit({ ...EMPTY_STATE });
    },
    async signIn(p) {
      await afterSignIn(await signInWithProvider(p));
    },
    async sendEmail(email) {
      await sendEmailCode(email);
    },
    async verifyEmail(email, code) {
      await afterSignIn(await verifyEmailCode(email, code));
    },
    async completeAuth(params) {
      await afterSignIn(await completeFromParams(params));
    },
    passphraseNeeded,
    async setBackupPassphrase(pass) {
      const snap = await setPassphrase(pass, envelope.current);
      let next: AppState = { ...stateRef.current, backupKeySet: true };
      if (snap) next = mergeSnapshot(next, snap);
      commit(next);
      setPassphraseNeeded(null);
      pushBackup(next).then((at) => commit({ ...stateRef.current, lastCloudSync: at })).catch(() => {});
    },
    skipBackupSetup() {
      setPassphraseNeeded(null);
    },
    async startBackupSetup() {
      const p = stateRef.current.profile;
      if (!p || p.provider === 'guest') return;
      envelope.current = await fetchEnvelope(p.id).catch(() => null);
      setPassphraseNeeded(envelope.current ? 'unlock' : 'create');
    },
    continueAsGuest() {
      setPassphraseNeeded(null);
      commit({ ...stateRef.current, profile: { id: 'guest', provider: 'guest' } });
    },
    async signOut() {
      await cloudSignOut();
      commit({ ...stateRef.current, profile: undefined, onboarded: false, backupKeySet: false });
    },
    async backupNow() {
      setBackingUp(true);
      try {
        const at = await pushBackup(stateRef.current);
        commit({ ...stateRef.current, lastCloudSync: at });
      } finally {
        setBackingUp(false);
      }
    },
  }), [ready, state, syncing, backingUp, syncNow, commit, apply, passphraseNeeded]);

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger(): Ctx {
  const c = useContext(LedgerContext);
  if (!c) throw new Error('useLedger must be used inside LedgerProvider');
  return c;
}
