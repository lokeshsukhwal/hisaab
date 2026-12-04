import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import Animated, { FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLedger } from '@/data/LedgerContext';
import type { Persona } from '@/engine';
import { BrandMark } from '@/ui/BrandMark';
import { CaptureSources } from '@/ui/CaptureSources';
import { Button, Glow, Row, T, haptic } from '@/ui/kit';
import { PersonaPicker } from '@/ui/PersonaPicker';
import { font, radius, useTheme } from '@/ui/theme';

export default function Setup() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { state, update, loadDemo } = useLedger();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(state.name || state.profile?.name?.split(' ')[0] || '');
  const [persona, setPersona] = useState<Persona>(state.persona);
  const [busy, setBusy] = useState(false);

  const finish = async (demo: boolean) => {
    setBusy(true);
    update({ name: name.trim(), persona, onboarded: true });
    if (demo) await loadDemo();
    haptic('success');
    router.replace('/');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Glow />
      <View style={{ flex: 1, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20, paddingHorizontal: 22, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <Row between style={{ marginBottom: 24 }}>
          <BrandMark size={36} />
          <Row gap={6}>
            {[0, 1, 2].map((i) => <View key={i} style={{ width: i === step ? 22 : 7, height: 7, borderRadius: 4, backgroundColor: i <= step ? c.brand : c.track }} />)}
          </Row>
        </Row>

        {step === 0 && (
          <Animated.View key="s0" entering={FadeInRight.springify().damping(18)} exiting={FadeOutLeft.duration(160)} style={{ flex: 1, gap: 18 }}>
            <T v="h1">Let's make it yours</T>
            <T v="sub">Hisaab tunes its advice to how you earn and spend.</T>
            <TextInput value={name} onChangeText={setName} placeholder="Your first name" placeholderTextColor={c.faint} style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.md, padding: 16, color: c.text, fontSize: 17, fontFamily: font.semibold }} />
            <T v="label">I AM A</T>
            <PersonaPicker value={persona} onChange={setPersona} />
            <View style={{ flex: 1 }} />
            <Button title="Continue" icon="arrow-forward" onPress={() => setStep(1)} />
          </Animated.View>
        )}

        {step === 1 && (
          <Animated.View key="s1" entering={FadeInRight.springify().damping(18)} exiting={FadeOutLeft.duration(160)} style={{ flex: 1, gap: 16 }}>
            <T v="h1">Switch on autopilot</T>
            <T v="sub">Turn on as many sources as you like. Everything is processed on this phone — nothing is uploaded unless you back up.</T>
            <CaptureSources compact />
            {Platform.OS === 'web' && !(() => { try { return window.localStorage.getItem('hisaab.preview') === 'android'; } catch { return false; } })() && <T v="small" center>This is the web preview. Install the app on your phone to read SMS and UPI alerts.</T>}
            <View style={{ flex: 1 }} />
            <Button title="Continue" icon="arrow-forward" onPress={() => setStep(2)} />
          </Animated.View>
        )}

        {step === 2 && (
          <Animated.View key="s2" entering={FadeInRight.springify().damping(18)} style={{ flex: 1, gap: 16, justifyContent: 'center' }}>
            <View style={{ alignItems: 'center', gap: 14 }}>
              <BrandMark size={84} />
              <T v="h1" center>You're all set{name ? `, ${name.trim()}` : ''}.</T>
              <T v="sub" center style={{ maxWidth: 340 }}>From now on, payments appear here by themselves. Ask Hisaab anything about your money, any time.</T>
            </View>
            <View style={{ height: 20 }} />
            <Button title="Start tracking" icon="checkmark-circle" onPress={() => finish(false)} loading={busy} />
            <Button title="Explore with 3 months of sample data" kind="secondary" icon="flask" onPress={() => finish(true)} disabled={busy} />
          </Animated.View>
        )}
      </View>
    </View>
  );
}
