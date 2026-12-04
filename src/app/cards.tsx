import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { useLedger } from '@/data/LedgerContext';
import { cardSummaries, categoryMeta, findDuplicateCharges, utilisationAdvice } from '@/engine';
import { Card, Divider, Empty, Ionicons, PressableScale, Progress, Reveal, Row, Screen, Section, T, compactINR, fmtDate, useMoney } from '@/ui/kit';
import { bankGradient, font, radius, useTheme } from '@/ui/theme';

export default function Cards() {
  const c = useTheme();
  const money = useMoney();
  const { state } = useLedger();
  const now = Date.now();
  const cards = useMemo(() => cardSummaries(state.transactions, state.upcoming, now), [state.transactions, state.upcoming]);
  const dups = useMemo(() => findDuplicateCharges(state.transactions), [state.transactions]);
  const totalSpent = cards.reduce((s, x) => s + x.spentThisCycle, 0);
  const totalDue = cards.reduce((s, x) => s + (x.due?.amount ?? 0), 0);
  const limits = cards.filter((x) => x.totalLimit);
  const overallUtil = limits.length ? limits.reduce((s, x) => s + x.spentThisCycle, 0) / limits.reduce((s, x) => s + (x.totalLimit ?? 0), 0) : undefined;
  const toneColor = { good: c.income, warn: c.warn, bad: c.expense };

  if (!cards.length) {
    return (
      <Screen padTop={false}>
        <Empty icon="card-outline" title="No credit cards yet" body="When you use a credit card, its SMS adds the card here with spends, limit, due dates and hidden charges." />
      </Screen>
    );
  }

  return (
    <Screen padTop={false}>
      <Reveal i={0}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Card style={{ flex: 1, gap: 4 }}>
            <T v="small">Spent this month</T>
            <T v="h2">{money(totalSpent)}</T>
          </Card>
          <Card style={{ flex: 1, gap: 4 }}>
            <T v="small">Bills due</T>
            <T v="h2" color={totalDue ? c.warn : c.text}>{money(totalDue)}</T>
          </Card>
        </View>
      </Reveal>
      {overallUtil !== undefined && (
        <Reveal i={1}>
          <Card style={{ gap: 8 }}>
            <Row between>
              <T v="bodyB">Credit used</T>
              <T v="bodyB" color={toneColor[utilisationAdvice(overallUtil)!.tone]}>{Math.round(overallUtil * 100)}%</T>
            </Row>
            <Progress value={overallUtil} max={1} color={toneColor[utilisationAdvice(overallUtil)!.tone]} />
            <T v="caption">{utilisationAdvice(overallUtil)!.label}. Lenders like to see under 30%.</T>
          </Card>
        </Reveal>
      )}

      {cards.map((k, i) => {
        const [g1, g2] = bankGradient(k.bankCode);
        const adv = utilisationAdvice(k.utilisation);
        const days = k.due ? Math.ceil((k.due.dueDate - now) / 86400e3) : undefined;
        return (
          <Reveal key={k.key} i={i + 2} style={{ gap: 10 }}>
            <PressableScale onPress={() => router.push({ pathname: '/transactions', params: { account: k.key } })} style={{ borderRadius: radius.lg, overflow: 'hidden' }}>
              <LinearGradient colors={[g1, g2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20, gap: 18, minHeight: 190 }}>
                <View style={{ position: 'absolute', right: -60, top: -60, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.10)' }} />
                <Row between>
                  <T v="h3" color="#fff">{k.bank}</T>
                  <Ionicons name="wifi" size={20} color="rgba(255,255,255,0.8)" style={{ transform: [{ rotate: '90deg' }] }} />
                </Row>
                <View style={{ width: 42, height: 30, borderRadius: 6, backgroundColor: 'rgba(255,220,150,0.85)' }} />
                <T v="h2" color="#fff" style={{ letterSpacing: 3 }}>••••  ••••  ••••  {k.last4 ?? '••••'}</T>
                <Row between>
                  <View>
                    <T v="caption" color="rgba(255,255,255,0.7)">SPENT THIS MONTH</T>
                    <T v="h3" color="#fff">{money(k.spentThisCycle)}</T>
                  </View>
                  {k.availableLimit !== undefined && (
                    <View style={{ alignItems: 'flex-end' }}>
                      <T v="caption" color="rgba(255,255,255,0.7)">AVAILABLE</T>
                      <T v="h3" color="#fff">{money(k.availableLimit)}</T>
                    </View>
                  )}
                </Row>
              </LinearGradient>
            </PressableScale>
            <Card style={{ gap: 12 }}>
              {k.due && (
                <Row between>
                  <Row gap={8}>
                    <Ionicons name="calendar" size={16} color={days! <= 3 ? c.expense : c.warn} />
                    <T v="bodyB">Bill {money(k.due.amount)}</T>
                  </Row>
                  <T v="small" color={days! <= 3 ? c.expense : c.warn} style={{ fontFamily: font.bold }}>{days! <= 0 ? 'Due today' : `Due ${fmtDate(k.due.dueDate)} · ${days}d`}</T>
                </Row>
              )}
              {k.due?.minDue !== undefined && <T v="caption">Minimum due {money(k.due.minDue)} — paying only this costs ~3.5% interest a month on the rest.</T>}
              {k.utilisation !== undefined && adv && (
                <View style={{ gap: 6 }}>
                  <Row between><T v="small">Limit used</T><T v="small" color={toneColor[adv.tone]} style={{ fontFamily: font.bold }}>{Math.round(k.utilisation * 100)}% of {compactINR(k.totalLimit!)}</T></Row>
                  <Progress value={k.utilisation} max={1} color={toneColor[adv.tone]} height={6} />
                  <T v="caption">{adv.label}</T>
                </View>
              )}
              <Row between>
                <T v="small">Last month</T>
                <T v="small" color={c.text}>{money(k.spentLastCycle)}</T>
              </Row>
              {k.topMerchants.length > 0 && (
                <>
                  <Divider inset={0} />
                  <T v="label">TOP SPENDS THIS MONTH</T>
                  {k.topMerchants.map((m) => (
                    <Row key={m.name} between><T v="small" color={c.text}>{m.name}</T><T v="small" color={c.text} style={{ fontFamily: font.bold }}>{money(m.amount)}</T></Row>
                  ))}
                </>
              )}
              {k.charges.length > 0 && (
                <>
                  <Divider inset={0} />
                  <Row gap={6}><Ionicons name="alert-circle" size={15} color={c.expense} /><T v="label" color={c.expense}>HIDDEN CHARGES FOUND</T></Row>
                  {k.charges.slice(0, 5).map((t) => (
                    <Row key={t.id} between><T v="small" color={c.text} numberOfLines={1} style={{ flex: 1 }}>{t.merchant ?? categoryMeta(t.category).label} · {fmtDate(t.date)}</T><T v="small" color={c.expense} style={{ fontFamily: font.bold }}>{money(t.amount)}</T></Row>
                  ))}
                  <T v="caption">Late fees and annual fees can often be reversed — call the bank and ask.</T>
                </>
              )}
            </Card>
          </Reveal>
        );
      })}

      {dups.length > 0 && (
        <Section title="Possible double charges" i={cards.length + 3}>
          <Card style={{ gap: 10, borderColor: c.expense + '55' }}>
            {dups.slice(0, 6).map(([a, b]) => (
              <PressableScale key={b.id} onPress={() => router.push({ pathname: '/txn/[id]', params: { id: b.id } })}>
                <Row between>
                  <View style={{ flex: 1 }}>
                    <T v="bodyB" numberOfLines={1}>{b.merchant}</T>
                    <T v="caption">Twice on {fmtDate(b.date)}, {Math.max(1, Math.round((b.date - a.date) / 60e3))} min apart</T>
                  </View>
                  <T v="bodyB" color={c.expense}>2 × {money(b.amount)}</T>
                </Row>
              </PressableScale>
            ))}
            <T v="caption">If you paid only once, ask the bank or merchant to refund the second charge.</T>
          </Card>
        </Section>
      )}
    </Screen>
  );
}
