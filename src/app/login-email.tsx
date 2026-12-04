import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';

import { useLedger } from '@/data/LedgerContext';
import { BrandMark } from '@/ui/BrandMark';
import { Button, Card, Ionicons, Row, Screen, T, haptic } from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

export default function LoginEmail() {
  const c = useTheme();
  const { sendEmail, verifyEmail } = useLedger();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const input = { backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.md, padding: 16, color: c.text, fontSize: 17, fontFamily: font.semibold };

  const send = async () => {
    setErr(''); setBusy(true);
    try { await sendEmail(email); setStep('code'); haptic('success'); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const verify = async () => {
    setErr(''); setBusy(true);
    try { await verifyEmail(email, code); haptic('success'); router.replace('/backup-key'); }
    catch (e) { setErr(/expired|invalid/i.test(String(e)) ? 'That code is wrong or has expired. Request a new one.' : e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <Screen padTop={false}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
        <BrandMark size={56} />
        <T v="h2" center>{step === 'email' ? 'Sign in with email' : 'Check your inbox'}</T>
        <T v="sub" center style={{ maxWidth: 320 }}>
          {step === 'email' ? 'No password needed. We\'ll email you a secure sign-in link.' : `We sent a sign-in link to ${email.trim()}. Open that email on this phone and tap “Sign in” — Hisaab opens and finishes by itself.`}
        </T>
      </View>
      {step === 'email' ? (
        <Animated.View entering={FadeInRight} style={{ gap: 14 }}>
          <TextInput value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor={c.faint} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoFocus style={input} />
          <Button title="Email me a sign-in link" icon="mail" disabled={!valid} loading={busy} onPress={send} />
        </Animated.View>
      ) : (
        <Animated.View entering={FadeInRight} style={{ gap: 14 }}>
          <Card style={{ gap: 6, alignItems: 'center' }}>
            <Ionicons name="mail-open" size={30} color={c.brand} />
            <T v="bodyB" center>Waiting for you to tap the link…</T>
            <T v="caption" center>Can't find it? Check Spam or Promotions. The link works once and expires in an hour.</T>
          </Card>
          <T v="caption" center>Got a 6-digit code instead? Enter it here:</T>
          <TextInput value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))} placeholder="Code from the email" placeholderTextColor={c.faint} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus style={[input, { fontSize: 26, letterSpacing: 6, textAlign: 'center' }]} />
          <Button title="Verify & continue" icon="checkmark-circle" disabled={code.length < 6} loading={busy} onPress={verify} />
          <Button title="Send a new link" kind="ghost" onPress={send} disabled={busy} />
        </Animated.View>
      )}
      {!!err && <T v="small" color={c.expense} center>{err}</T>}
      <Row gap={6} style={{ justifyContent: 'center', marginTop: 8 }}>
        <Ionicons name="lock-closed" size={12} color={c.faint} />
        <T v="caption" color={c.faint}>Your data is end-to-end encrypted before it leaves the phone.</T>
      </Row>
    </Screen>
  );
}
