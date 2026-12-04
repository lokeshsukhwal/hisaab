// Sign-in (email code / magic link, Google, GitHub, Apple) and END-TO-END ENCRYPTED cloud backup
// on Supabase. The server stores only ciphertext; the key is derived from the user's backup
// passphrase and kept in the phone's secure storage.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import type { AskContext, Answer, Transaction } from '@/engine';

import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { kvStorage } from './kv';
import { clearBackupKey, loadBackupKey, saveBackupKey } from './keystore';
import { decryptJSON, deriveKey, encryptJSON, keyFromB64, keyToB64, newSalt, type Envelope } from './secureCrypto';
import type { AppState, Profile } from './store';

export const isCloudConfigured = !!(SUPABASE_URL && SUPABASE_KEY);

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  if (!isCloudConfigured) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { storage: kvStorage, flowType: 'pkce', autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web' },
    });
  }
  return client;
}

export type Provider = 'google' | 'github' | 'apple';
export const redirectUrl = () => Linking.createURL('auth-callback');

WebBrowser.maybeCompleteAuthSession();

/** Finishes sign-in from a redirect URL or its query params (code / tokens). */
export async function completeFromParams(params: Record<string, string | undefined>): Promise<Profile> {
  const sb = supabase();
  if (!sb) throw new Error('Cloud is not configured');
  if (params.error_description || params.error) throw new Error(params.error_description ?? params.error);
  if (params.code) {
    const { error } = await sb.auth.exchangeCodeForSession(params.code);
    if (error) throw error;
  } else if (params.access_token && params.refresh_token) {
    const { error } = await sb.auth.setSession({ access_token: params.access_token, refresh_token: params.refresh_token });
    if (error) throw error;
  } else if (params.token_hash && params.type) {
    const { error } = await sb.auth.verifyOtp({ token_hash: params.token_hash, type: params.type as 'email' | 'magiclink' });
    if (error) throw error;
  }
  return currentProfile();
}

function paramsFromUrl(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const q = url.split(/[?#]/).slice(1).join('&');
  for (const part of q.split('&')) {
    const [k, v] = part.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent((v ?? '').replace(/\+/g, ' '));
  }
  return out;
}

export async function signInWithProvider(provider: Provider): Promise<Profile> {
  const sb = supabase();
  if (!sb) throw new Error('Cloud is not configured');
  const redirectTo = redirectUrl();
  const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data?.url) throw error ?? new Error('Could not start sign-in');
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') throw new Error('Sign-in was cancelled');
  return completeFromParams(paramsFromUrl(res.url));
}

/** Sends a 6-digit code (and a sign-in link) to the email address. */
export async function sendEmailCode(email: string): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error('Cloud is not configured');
  const { error } = await sb.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true, emailRedirectTo: redirectUrl() } });
  if (error) throw error;
}

export async function verifyEmailCode(email: string, code: string): Promise<Profile> {
  const sb = supabase();
  if (!sb) throw new Error('Cloud is not configured');
  const { error } = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
  if (error) throw error;
  return currentProfile();
}

export async function currentProfile(): Promise<Profile> {
  const sb = supabase();
  const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
  const u = data.user;
  if (!u) throw new Error('Not signed in');
  const meta = (u.user_metadata ?? {}) as Record<string, string>;
  const prov = (u.app_metadata?.provider as string) ?? 'email';
  return {
    id: u.id,
    email: u.email ?? undefined,
    name: meta.full_name ?? meta.name ?? meta.user_name ?? undefined,
    avatar: meta.avatar_url ?? meta.picture ?? undefined,
    provider: (['google', 'github', 'apple'].includes(prov) ? prov : 'email') as Profile['provider'],
  };
}

export async function signOut() {
  await supabase()?.auth.signOut().catch(() => {});
  await clearBackupKey().catch(() => {});
}

// ---------- end-to-end encrypted backup ----------
type Snapshot = Pick<AppState, 'transactions' | 'rules' | 'budgets' | 'persona' | 'name' | 'savingsGoalPct' | 'upcoming' | 'assets' | 'liabilities' | 'goals'>;

interface StoredKey { salt: string; key: string }

export async function hasBackupKey(): Promise<boolean> {
  return !!(await loadBackupKey());
}

async function currentKey(): Promise<{ key: Uint8Array; salt: string } | null> {
  const raw = await loadBackupKey();
  if (!raw) return null;
  const k = JSON.parse(raw) as StoredKey;
  return { key: keyFromB64(k.key), salt: k.salt };
}

/** Is there already an encrypted backup for this user (needs the passphrase to restore)? */
export async function fetchEnvelope(userId: string): Promise<Envelope | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.from('hisaab_backups').select('data').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  const env = data?.data as Envelope | undefined;
  return env && env.alg === 'scrypt-aes256gcm' ? env : null;
}

/** Create a new passphrase (first backup) or unlock an existing backup with it. */
export async function setPassphrase(passphrase: string, existing: Envelope | null): Promise<Snapshot | null> {
  const salt = existing?.salt ?? newSalt();
  const key = await deriveKey(passphrase, salt);
  let snap: Snapshot | null = null;
  if (existing) {
    try {
      snap = decryptJSON<Snapshot>(existing, key);
    } catch {
      throw new Error('That passphrase doesn\'t unlock your backup. Please try again.');
    }
  }
  await saveBackupKey(JSON.stringify({ salt, key: keyToB64(key) } satisfies StoredKey));
  return snap;
}

export async function pushBackup(state: AppState): Promise<number> {
  const sb = supabase();
  if (!sb || !state.profile || state.profile.provider === 'guest') throw new Error('Sign in to back up');
  const k = await currentKey();
  if (!k) throw new Error('Set a backup passphrase first');
  const snap: Snapshot = { transactions: state.transactions, rules: state.rules, budgets: state.budgets, persona: state.persona, name: state.name, savingsGoalPct: state.savingsGoalPct, upcoming: state.upcoming, assets: state.assets, liabilities: state.liabilities, goals: state.goals };
  const env = encryptJSON(snap, k.key, k.salt);
  const now = new Date().toISOString();
  const { error } = await sb.from('hisaab_backups').upsert({ user_id: state.profile.id, data: env, updated_at: now });
  if (error) throw error;
  return Date.parse(now);
}

/** Union of local and cloud data, newest first. */
export function mergeSnapshot(state: AppState, snap: Snapshot): AppState {
  const byId = new Map<string, Transaction>();
  for (const t of snap.transactions ?? []) byId.set(t.id, t);
  for (const t of state.transactions) byId.set(t.id, t);
  const uniq = <T extends { id: string }>(a: T[] = [], b: T[] = []) => [...new Map([...a, ...b].map((x) => [x.id, x])).values()];
  return {
    ...state,
    transactions: [...byId.values()].sort((a, b) => b.date - a.date),
    rules: { ...(snap.rules ?? {}), ...state.rules },
    budgets: { ...(snap.budgets ?? {}), ...state.budgets },
    name: state.name || snap.name || '',
    upcoming: state.upcoming.length ? state.upcoming : snap.upcoming ?? [],
    assets: uniq(snap.assets, state.assets),
    liabilities: uniq(snap.liabilities, state.liabilities),
    goals: uniq(snap.goals, state.goals),
  };
}

// ---------- optional cloud AI for open-ended questions ----------
export async function askCloud(question: string, summary: string, ctx: Pick<AskContext, 'persona'>): Promise<Answer | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.functions.invoke('ask-hisaab', { body: { question, summary, persona: ctx.persona } });
  if (error || !data?.text) return null;
  return { text: String(data.text) };
}
