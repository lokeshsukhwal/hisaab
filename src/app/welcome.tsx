import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLedger } from '@/data/LedgerContext';
import type { Provider } from '@/data/cloud';
import { BrandMark } from '@/ui/BrandMark';
import { Ionicons, PressableScale, Row, T, haptic, type IconName } from '@/ui/kit';
import { font, radius } from '@/ui/theme';

function Orb({ color, size, x, y, delay }: { color: string; size: number; x: number; y: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 5200, easing: Easing.inOut(Easing.sin) })), -1));
  }, [t, delay]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: t.value * 40 - 20 }, { translateY: t.value * -50 + 25 }, { scale: 1 + t.value * 0.15 }] }));
  return <Animated.View style={[{ position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: 0.55 }, a]} />;
}

const FLOAT = [
  { icon: 'fast-food' as IconName, color: '#FB923C', name: 'Swiggy', amt: '−₹349', tag: 'Food · auto-tracked' },
  { icon: 'briefcase' as IconName, color: '#4ADE80', name: 'Salary', amt: '+₹85,000', tag: 'HDFC ••7788' },
  { icon: 'water' as IconName, color: '#38BDF8', name: 'Country Delight', amt: '−₹64', tag: 'Dairy · via PhonePe' },
];

function FloatCard({ i }: { i: number }) {
  const f = FLOAT[i];
  const t = useSharedValue(0);
  useEffect(() => { t.value = withRepeat(withTiming(1, { duration: 3000 + i * 700, easing: Easing.inOut(Easing.sin) }), -1, true); }, [t, i]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: t.value * 8 }] }));
  return (
    <Animated.View entering={FadeInDown.delay(400 + i * 180).springify().damping(16)} style={[{ alignSelf: i === 1 ? 'flex-end' : i === 2 ? 'center' : 'flex-start' }, a]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingLeft: 10, paddingRight: 16, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' }}>
        <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: f.color + '33', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={f.icon} size={17} color={f.color} />
        </View>
        <View>
          <Row gap={14} between>
            <T v="small" color="#fff" style={{ fontFamily: font.bold }}>{f.name}</T>
            <T v="small" color={f.amt.startsWith('+') ? '#7CF5B5' : '#fff'} style={{ fontFamily: font.bold }}>{f.amt}</T>
          </Row>
          <T v="caption" color="rgba(255,255,255,0.6)">{f.tag}</T>
        </View>
      </View>
    </Animated.View>
  );
}

function AuthButton({ icon, label, onPress, dark, busy }: { icon: IconName; label: string; onPress: () => void; dark?: boolean; busy?: boolean }) {
  return (
    <PressableScale onPress={onPress} disabled={busy} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 15, borderRadius: radius.md, backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#FFFFFF', borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.18)' : '#FFFFFF' }}>
      <Ionicons name={icon} size={20} color={dark ? '#fff' : '#0B0B12'} />
      <T v="bodyB" color={dark ? '#fff' : '#0B0B12'} style={{ fontFamily: font.bold }}>{busy ? 'Opening…' : label}</T>
    </PressableScale>
  );
}

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { signIn, continueAsGuest } = useLedger();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [err, setErr] = useState('');

  const go = async (p: Provider) => {
    setErr('');
    setBusy(p);
    try {
      await signIn(p);
      haptic('success');
      router.replace('/backup-key');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(/not enabled|unsupported provider|validation_failed/i.test(msg) ? `${p[0].toUpperCase() + p.slice(1)} sign-in isn't switched on yet — continue with email for now.` : msg);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#0A0716' }}>
      <LinearGradient colors={['#1B1050', '#0A0716', '#04110F']} locations={[0, 0.55, 1]} style={{ position: 'absolute', inset: 0 } as never} />
      <Orb color="#6B4CFF" size={320} x={-90} y={-60} delay={0} />
      <Orb color="#16B8A6" size={260} x={180} y={260} delay={900} />
      <Orb color="#C04CFF" size={180} x={-40} y={420} delay={1800} />
      <LinearGradient colors={['transparent', 'rgba(7,6,16,0.75)', '#07060F']} locations={[0, 0.5, 1]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' }} />

      <View style={{ flex: 1, paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24, paddingHorizontal: 24, maxWidth: 520, width: '100%', alignSelf: 'center', justifyContent: 'space-between' }}>
        <Animated.View entering={FadeIn.duration(600)}>
          <Row gap={12}>
            <BrandMark size={44} />
            <T v="h2" color="#fff" style={{ fontFamily: font.heavy }}>Hisaab</T>
          </Row>
        </Animated.View>

        <View style={{ gap: 12, paddingVertical: 20 }}>
          {[0, 1, 2].map((i) => <FloatCard key={i} i={i} />)}
        </View>

        <View style={{ gap: 14 }}>
          <Animated.View entering={FadeInDown.delay(200).springify().damping(18)}>
            <T v="display" color="#fff">Your money,{'\n'}on autopilot.</T>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(320).springify().damping(18)}>
            <T v="body" color="rgba(255,255,255,0.72)">
              Every UPI, card and bank payment is tracked by itself — from SMS, Google Pay and PhonePe alerts, and bank statements. Your personal CA does the rest.
            </T>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(460).springify().damping(18)} style={{ gap: 10, marginTop: 8 }}>
            <AuthButton icon="mail" label="Continue with email" onPress={() => router.push('/login-email')} />
            <AuthButton icon="logo-google" label="Continue with Google" onPress={() => go('google')} busy={busy === 'google'} dark />
            {Platform.OS !== 'android' && <AuthButton icon="logo-apple" label="Continue with Apple" onPress={() => go('apple')} busy={busy === 'apple'} dark />}
            <AuthButton icon="logo-github" label="Continue with GitHub" onPress={() => go('github')} busy={busy === 'github'} dark />
            <PressableScale onPress={() => { continueAsGuest(); router.replace('/setup'); }} style={{ paddingVertical: 12, alignItems: 'center' }}>
              <T v="sub" color="rgba(255,255,255,0.8)" style={{ fontFamily: font.semibold }}>Continue without an account →</T>
            </PressableScale>
          </Animated.View>

          {!!err && <T v="small" color="#FF9BAA" center>{err}</T>}
          <Row gap={6} style={{ justifyContent: 'center' }}>
            <Ionicons name="lock-closed" size={11} color="rgba(255,255,255,0.45)" />
            <T v="caption" color="rgba(255,255,255,0.45)">End-to-end encrypted backup. No bank passwords, ever.</T>
          </Row>
        </View>
      </View>
    </View>
  );
}
