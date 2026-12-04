// Fingerprint / Face ID lock, shown on launch and whenever the app returns from background.
import * as LocalAuthentication from 'expo-local-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, View } from 'react-native';

import { useLedger } from '@/data/LedgerContext';

import { BrandMark } from './BrandMark';
import { Button, T } from './kit';
import { useTheme } from './theme';

export function LockGate({ children }: { children: ReactNode }) {
  const c = useTheme();
  const { state, ready } = useLedger();
  const enabled = ready && state.appLock && Platform.OS !== 'web';
  const [locked, setLocked] = useState(true);
  const leftAt = useRef(0);

  const unlock = useCallback(async () => {
    try {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Hisaab', fallbackLabel: 'Use phone PIN' });
      if (r.success) setLocked(false);
    } catch {
      setLocked(false);
    }
  }, []);

  useEffect(() => { if (enabled && locked) unlock(); }, [enabled, locked, unlock]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') leftAt.current = Date.now();
      if (s === 'active' && enabled && leftAt.current && Date.now() - leftAt.current > 60e3) setLocked(true);
    });
    return () => sub.remove();
  }, [enabled]);

  if (!enabled || !locked) return <>{children}</>;
  return (
    <LinearGradient colors={[c.heroA, '#0B0820']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 32 }}>
      <BrandMark size={76} />
      <T v="h2" color="#fff">Hisaab is locked</T>
      <T v="sub" color="rgba(255,255,255,0.7)" center>Your money stays private.</T>
      <View style={{ width: '100%', maxWidth: 320 }}>
        <Button title="Unlock" icon="finger-print" kind="light" onPress={unlock} />
      </View>
    </LinearGradient>
  );
}
