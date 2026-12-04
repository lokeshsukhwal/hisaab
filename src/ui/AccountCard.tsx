import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { View } from 'react-native';

import type { AccountSummary } from '@/engine';

import { Ionicons, PressableScale, Row, T, compactINR, useMoney } from './kit';
import { bankGradient, font, radius } from './theme';

/** A payment-card style tile for one bank account / credit card / wallet. */
export function AccountCard({ a, month, full }: { a: AccountSummary; month?: AccountSummary; full?: boolean }) {
  const money = useMoney();
  const [g1, g2] = bankGradient(a.bankCode);
  const kind = a.kind === 'credit_card' ? 'Credit card' : a.kind === 'wallet' ? 'Wallet' : a.kind === 'app' ? 'UPI app' : a.kind === 'cash' ? 'Cash' : 'Savings';
  return (
    <PressableScale onPress={() => router.push({ pathname: '/transactions', params: { account: a.key } })} style={{ width: full ? '100%' : 236, height: 142, borderRadius: radius.lg, overflow: 'hidden' }}>
      <LinearGradient colors={[g1, g2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, padding: 16, justifyContent: 'space-between' }}>
        <View style={{ position: 'absolute', right: -40, top: -50, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.10)' }} />
        <View style={{ position: 'absolute', right: 20, bottom: -70, width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        <Row between>
          <T v="bodyB" color="#fff" numberOfLines={1} style={{ fontFamily: font.bold, flex: 1 }}>{a.bank === 'State Bank of India' ? 'SBI' : a.bank}</T>
          <Ionicons name={a.kind === 'credit_card' ? 'card' : a.kind === 'app' ? 'phone-portrait' : 'business'} size={18} color="rgba(255,255,255,0.85)" />
        </Row>
        <View>
          <T v="caption" color="rgba(255,255,255,0.7)">{a.balance !== undefined ? 'Balance' : a.kind === 'credit_card' ? 'Spent this month' : 'Out this month'}</T>
          <T v="h2" color="#fff">{a.balance !== undefined ? money(a.balance) : money(month?.outflow ?? 0)}</T>
        </View>
        <Row between>
          <T v="caption" color="rgba(255,255,255,0.8)" style={{ letterSpacing: 1.5 }}>{kind.toUpperCase()}  ••{a.last4 ?? '••'}</T>
          <T v="caption" color="rgba(255,255,255,0.8)">+{compactINR(month?.inflow ?? 0)}  −{compactINR(month?.outflow ?? 0)}</T>
        </Row>
      </LinearGradient>
    </PressableScale>
  );
}
