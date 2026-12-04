import * as LocalAuthentication from 'expo-local-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, Platform, View } from 'react-native';

import { exportCsv } from '@/data/exportCsv';
import { useLedger } from '@/data/LedgerContext';
import { CaptureSources } from '@/ui/CaptureSources';
import { Button, Card, Chip, Divider, Ionicons, PressableScale, Reveal, Row, Screen, Section, T, Toggle, haptic, type IconName } from '@/ui/kit';
import { PersonaPicker } from '@/ui/PersonaPicker';
import { font, useTheme } from '@/ui/theme';

function Item({ icon, color, title, sub, right, onPress, danger }: { icon: IconName; color: string; title: string; sub?: string; right?: ReactNode; onPress?: () => void; danger?: boolean }) {
  const c = useTheme();
  const body = (
    <Row gap={12} style={{ paddingVertical: 12 }}>
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <T v="bodyB" color={danger ? c.expense : undefined}>{title}</T>
        {sub && <T v="caption">{sub}</T>}
      </View>
      {right ?? (onPress && <Ionicons name="chevron-forward" size={18} color={c.faint} />)}
    </Row>
  );
  return onPress ? <PressableScale onPress={onPress} scaleTo={0.99}>{body}</PressableScale> : body;
}

const PROVIDER: Record<string, { label: string; icon: IconName }> = {
  google: { label: 'Google', icon: 'logo-google' },
  email: { label: 'Email', icon: 'mail' },
  github: { label: 'GitHub', icon: 'logo-github' },
  apple: { label: 'Apple', icon: 'logo-apple' },
  guest: { label: 'Guest · on this phone only', icon: 'phone-portrait' },
};

export default function Me() {
  const c = useTheme();
  const { state, update, loadDemo, resetAll, signOut, backupNow, backingUp, startBackupSetup } = useLedger();
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState('');
  const p = state.profile;
  const guest = !p || p.provider === 'guest';
  const name = state.name || p?.name || 'You';

  const toggleLock = async (v: boolean) => {
    if (v && Platform.OS !== 'web') {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!has || !enrolled) { setMsg('Set up fingerprint, face or a screen lock on your phone first.'); return; }
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on app lock' });
      if (!r.success) return;
    }
    update({ appLock: v });
  };

  return (
    <Screen>
      <Reveal i={0}><T v="h1">Me</T></Reveal>

      <Reveal i={1}>
        <Card style={{ gap: 14 }}>
          <Row gap={14}>
            {p?.avatar ? (
              <Image source={{ uri: p.avatar }} style={{ width: 58, height: 58, borderRadius: 20 }} />
            ) : (
              <LinearGradient colors={['#9D8CFF', '#18B7A8']} style={{ width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
                <T v="h2" color="#fff">{name[0]?.toUpperCase()}</T>
              </LinearGradient>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <T v="h3">{name}</T>
              {p?.email && <T v="small">{p.email}</T>}
              <Row gap={5}>
                <Ionicons name={PROVIDER[p?.provider ?? 'guest'].icon} size={12} color={c.sub} />
                <T v="caption">{PROVIDER[p?.provider ?? 'guest'].label}</T>
              </Row>
            </View>
          </Row>
          {guest ? (
            <Button title="Sign in for encrypted backup" icon="cloud-upload-outline" kind="secondary" onPress={() => { signOut(); router.replace('/welcome'); }} />
          ) : !state.backupKeySet ? (
            <Button title="Set up encrypted backup" icon="lock-closed" kind="secondary" onPress={async () => { await startBackupSetup(); router.push('/backup-key'); }} />
          ) : (
            <Row gap={10}>
              <View style={{ flex: 1 }}>
                <Row gap={4}><Ionicons name="lock-closed" size={11} color={c.income} /><T v="caption" color={c.income}>End-to-end encrypted backup</T></Row>
                <T v="small" color={c.text}>{state.lastCloudSync ? `Backed up ${new Date(state.lastCloudSync).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Not backed up yet'}</T>
              </View>
              <Button title="Back up" icon="cloud-upload" kind="secondary" loading={backingUp} onPress={() => backupNow().then(() => setMsg('Backed up ✓')).catch((e) => setMsg(String(e?.message ?? e)))} />
            </Row>
          )}
        </Card>
      </Reveal>

      <Reveal i={2}>
        <Card style={{ paddingVertical: 4 }}>
          <Item icon="card" color="#F59E0B" title="Credit cards" sub="Limits, due dates, hidden charges, double charges" onPress={() => router.push('/cards')} />
          <Divider inset={48} />
          <Item icon="trending-up" color="#34D399" title="Net worth & goals" sub="Investments, loans, savings goals, 80C" onPress={() => router.push('/wealth')} />
          <Divider inset={48} />
          <Item icon="list" color="#8B7CFF" title="Accounts" sub="Every bank, card and wallet" onPress={() => router.push('/accounts')} />
        </Card>
      </Reveal>

      <Section title="Automatic tracking" i={2}>
        <CaptureSources />
      </Section>

      <Section title="Personal CA" i={3}>
        <Card style={{ gap: 14 }}>
          <T v="sub">I am a…</T>
          <PersonaPicker value={state.persona} onChange={(persona) => update({ persona })} />
          <T v="sub">Monthly savings goal</T>
          <Row gap={8}>
            {[0.1, 0.2, 0.3, 0.4, 0.5].map((x) => <Chip key={x} label={`${x * 100}%`} active={state.savingsGoalPct === x} onPress={() => update({ savingsGoalPct: x })} />)}
          </Row>
          <Divider inset={0} />
          <Item icon="pie-chart" color="#3DD6C6" title="Monthly budgets" sub="Warnings before you overspend" onPress={() => router.push('/budgets')} />
        </Card>
      </Section>

      <Section title="Privacy & alerts" i={4}>
        <Card style={{ paddingVertical: 4 }}>
          <Item icon="finger-print" color="#8B7CFF" title="App lock" sub="Fingerprint / Face ID when opening" right={<Toggle value={state.appLock} onChange={toggleLock} />} />
          <Divider inset={48} />
          <Item icon="eye-off" color="#60A5FA" title="Hide amounts" sub="For when someone's looking" right={<Toggle value={state.hideAmounts} onChange={(v) => update({ hideAmounts: v })} />} />
          <Divider inset={48} />
          <Item icon="notifications" color="#F472B6" title="Smart alerts" sub="Salary, big spends, budgets, bills due" right={<Toggle value={state.smartAlerts} onChange={(v) => update({ smartAlerts: v })} />} />
        </Card>
      </Section>

      <Section title="Your data" i={5}>
        <Card style={{ paddingVertical: 4 }}>
          <Item icon="download" color="#34D399" title="Export to Excel (CSV)" sub={`${state.transactions.length} transactions`} onPress={() => exportCsv(state.transactions).catch((e) => setMsg(String(e)))} />
          <Divider inset={48} />
          <Item icon="document-text" color="#F59E0B" title="Import bank statement" sub="CSV from any bank's net-banking" onPress={() => router.push('/import')} />
          <Divider inset={48} />
          <Item icon="flask" color="#A78BFA" title="Load sample data" sub="3 months · 5 banks · a credit card (replaces data)" onPress={async () => { await loadDemo(); haptic('success'); setMsg('Sample data loaded'); }} />
          <Divider inset={48} />
          <Item icon="trash" color="#FF6B81" danger title={confirm ? 'Tap again to erase everything' : 'Delete all data'} sub="Removes every transaction from this phone" onPress={async () => {
            if (!confirm) { setConfirm(true); setTimeout(() => setConfirm(false), 4000); return; }
            await resetAll();
            router.replace('/welcome');
          }} />
          {!guest && (
            <>
              <Divider inset={48} />
              <Item icon="log-out" color="#9BA1B5" title="Sign out" onPress={async () => { await signOut(); router.replace('/welcome'); }} />
            </>
          )}
        </Card>
      </Section>
      {!!msg && <T v="sub" color={c.brand} center>{msg}</T>}

      <Reveal i={6}>
        <Card style={{ gap: 8, borderColor: c.brand + '40' }}>
          <Row gap={8}><Ionicons name="lock-closed" size={16} color={c.brand} /><T v="bodyB" style={{ fontFamily: font.bold }}>Private by design</T></Row>
          <T v="small">SMS and payment alerts are read on your phone. Backups are encrypted on the phone with your passphrase (AES-256) before upload, so nobody else — not even Hisaab — can read them. App lock uses your fingerprint or Face ID. Hisaab never asks for bank passwords, PINs, OTPs or card numbers.</T>
        </Card>
      </Reveal>
      <T v="caption" center color={c.faint}>Hisaab 2.0 · Made in India</T>
    </Screen>
  );
}
