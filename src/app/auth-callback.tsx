// Opened by the sign-in link in the email (hisaab://auth-callback?code=...).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useLedger } from '@/data/LedgerContext';
import { Button, T } from '@/ui/kit';
import { useTheme } from '@/ui/theme';

export default function AuthCallback() {
  const c = useTheme();
  const params = useLocalSearchParams<Record<string, string>>();
  const { completeAuth, ready } = useLedger();
  const [err, setErr] = useState('');
  const done = useRef(false);

  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    completeAuth(params).then(() => router.replace('/backup-key')).catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [ready, params, completeAuth]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 30 }}>
      {err ? (
        <>
          <T v="h3" center>Couldn't sign you in</T>
          <T v="sub" center>{err}</T>
          <Button title="Try again" onPress={() => router.replace('/welcome')} />
        </>
      ) : (
        <>
          <ActivityIndicator color={c.brand} size="large" />
          <T v="sub">Signing you in…</T>
        </>
      )}
    </View>
  );
}
