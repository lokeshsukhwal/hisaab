// Create (first time) or enter (new phone) the passphrase that encrypts the cloud backup.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';

import { useLedger } from '@/data/LedgerContext';
import { Button, Card, Ionicons, Row, Screen, T, haptic } from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

function strength(p: string) {
  let s = 0;
  if (p.length >= 10) s++;
  if (p.length >= 14) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p) || /\s/.test(p)) s++;
  return Math.min(4, s);
}

export default function BackupKey() {
  const c = useTheme();
  const { state, passphraseNeeded, setBackupPassphrase, skipBackupSetup } = useLedger();
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const mode = passphraseNeeded ?? (state.backupKeySet ? null : 'create');
  const next = () => router.replace(state.onboarded ? '/' : '/setup');

  useEffect(() => { if (state.profile && state.backupKeySet && !passphraseNeeded) next(); }, [state.backupKeySet, passphraseNeeded]); // eslint-disable-line react-hooks/exhaustive-deps

  const st = strength(p1);
  const ok = mode === 'unlock' ? p1.length >= 1 : p1.length >= 10 && p1 === p2 && st >= 2;
  const input = { backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.md, padding: 16, color: c.text, fontSize: 16, fontFamily: font.semibold };

  const submit = async () => {
    setErr(''); setBusy(true);
    // let the spinner paint before the (CPU-heavy) key derivation starts
    await new Promise((r) => setTimeout(r, 60));
    try { await setBackupPassphrase(p1); haptic('success'); next(); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 10, paddingTop: 20 }}>
        <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: c.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={mode === 'unlock' ? 'key' : 'shield-checkmark'} size={34} color={c.brand} />
        </View>
        <T v="h1" center>{mode === 'unlock' ? 'Unlock your backup' : 'Protect your backup'}</T>
        <T v="sub" center style={{ maxWidth: 340 }}>
          {mode === 'unlock'
            ? 'Enter the backup passphrase you created earlier to restore your transactions on this phone.'
            : 'Choose a passphrase. Your data is encrypted on this phone with it before upload — nobody else can read it, not even us.'}
        </T>
      </View>

      <TextInput value={p1} onChangeText={setP1} placeholder={mode === 'unlock' ? 'Backup passphrase' : 'At least 10 characters'} placeholderTextColor={c.faint} secureTextEntry autoCapitalize="none" style={input} />
      {mode !== 'unlock' && (
        <>
          <Row gap={6}>
            {[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < st ? (st >= 3 ? c.income : st >= 2 ? c.warn : c.expense) : c.track }} />)}
          </Row>
          <TextInput value={p2} onChangeText={setP2} placeholder="Type it again" placeholderTextColor={c.faint} secureTextEntry autoCapitalize="none" style={input} />
          {!!p2 && p1 !== p2 && <T v="small" color={c.expense}>Passphrases don't match.</T>}
          <Card style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderColor: c.warn + '55' }}>
            <Ionicons name="warning" size={18} color={c.warn} />
            <T v="small" style={{ flex: 1 }}>Write it down somewhere safe. Because only you hold it, it can't be reset — a lost passphrase means the cloud copy can't be opened (data on this phone stays).</T>
          </Card>
        </>
      )}
      {!!err && <T v="small" color={c.expense}>{err}</T>}
      <Button title={busy ? 'Encrypting…' : mode === 'unlock' ? 'Unlock & restore' : 'Turn on encrypted backup'} icon="lock-closed" disabled={!ok} loading={busy} onPress={submit} />
      <Button title="Skip for now" kind="ghost" onPress={() => { skipBackupSetup(); next(); }} disabled={busy} />
    </Screen>
  );
}
