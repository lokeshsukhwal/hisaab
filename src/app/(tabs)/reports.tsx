import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { exportCsv } from '@/data/exportCsv';
import { useLedger } from '@/data/LedgerContext';
import {
  accountsSummary, buildInsights, findRecurring, inRange, isExpense, needsWantsSavings, periodBuckets, periodWindow, PERIODS, summarize,
  type CategoryId, type Period,
} from '@/engine';
import { Donut, FlowBars } from '@/ui/charts';
import {
  Button, Card, CategoryIcon, Divider, Empty, Ionicons, Progress, Reveal, Row, Screen, Section, Segmented, T, compactINR, shortAccount, useMoney,
} from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

function Stat({ label, value, delta, color, invert }: { label: string; value: string; delta?: number | null; color?: string; invert?: boolean }) {
  const c = useTheme();
  const good = delta === null || delta === undefined ? null : invert ? delta < 0 : delta > 0;
  return (
    <Card style={{ flex: 1, minWidth: 150, gap: 6 }} pad={4}>
      <T v="small">{label}</T>
      <T v="h2" color={color}>{value}</T>
      {delta !== null && delta !== undefined && Number.isFinite(delta) && delta !== 0 && (
        <Row gap={3}>
          <Ionicons name={delta >= 0 ? 'trending-up' : 'trending-down'} size={13} color={good ? c.income : c.expense} />
          <T v="caption" color={good ? c.income : c.expense}>{Math.abs(delta)}% vs same point last time</T>
        </Row>
      )}
    </Card>
  );
}

export default function Reports() {
  const c = useTheme();
  const money = useMoney();
  const { state } = useLedger();
  const [period, setPeriod] = useState<Period>('month');
  const [offset, setOffset] = useState(0);
  const now = Date.now();
  const tx = state.transactions;

  const win = useMemo(() => periodWindow(period, now, offset), [period, offset]);
  // compare like with like: the same number of elapsed days in the previous period
  const pw = useMemo(() => { const w = periodWindow(period, now, offset - 1); return offset === 0 ? { ...w, to: Math.min(w.to, w.from + (now - win.from)) } : w; }, [period, offset, win]);
  const inWin = useMemo(() => inRange(tx, win.from, win.to), [tx, win]);
  const s = useMemo(() => summarize(inWin), [inWin]);
  const p = useMemo(() => summarize(inRange(tx, pw.from, pw.to)), [tx, pw]);
  const buckets = useMemo(() => periodBuckets(tx, period, win), [tx, period, win]);
  const nws = needsWantsSavings(s);
  const insights = useMemo(() => buildInsights(tx, state.persona, now), [tx, state.persona]);
  const recurring = useMemo(() => findRecurring(tx), [tx]);
  const accounts = useMemo(() => accountsSummary(inWin), [inWin]);
  const merchants = useMemo(() => {
    const map = new Map<string, { name: string; amount: number; count: number; category: CategoryId }>();
    for (const t of inWin.filter(isExpense)) {
      const k = (t.merchant ?? '?').toLowerCase();
      const m = map.get(k) ?? { name: t.merchant ?? 'Unknown', amount: 0, count: 0, category: t.category };
      m.amount += t.amount; m.count++;
      map.set(k, m);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount).slice(0, 6);
  }, [inWin]);
  const pct = (a: number, b: number) => { const v = b > 0 ? Math.round(((a - b) / b) * 100) : null; return v !== null && Math.abs(v) <= 300 ? v : null; };
  const toneColor = { good: c.income, warn: c.warn, info: c.brand };
  const toneIcon = { good: 'checkmark-circle', warn: 'alert-circle', info: 'bulb' } as const;

  if (!tx.length) {
    return (
      <Screen>
        <T v="h1">Reports</T>
        <Empty icon="pie-chart-outline" title="Reports appear as money moves" body="Daily, weekly, monthly, quarterly and yearly reports are built automatically." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Reveal i={0}>
        <Row between>
          <View>
            <T v="h1">Reports</T>
            <T v="sub">Your personal CA, in numbers</T>
          </View>
          <Pressable onPress={() => exportCsv(inWin)} hitSlop={8} style={{ padding: 10, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke }}>
            <Ionicons name="download-outline" size={20} color={c.text} />
          </Pressable>
        </Row>
      </Reveal>

      <Reveal i={1}>
        <Segmented options={PERIODS.map((x) => ({ id: x.id, label: x.label }))} value={period} onChange={(x) => { setPeriod(x); setOffset(0); }} />
      </Reveal>
      <Reveal i={2}>
        <Row between>
          <Pressable hitSlop={12} onPress={() => setOffset((o) => o - 1)} style={{ padding: 6 }}><Ionicons name="chevron-back" size={22} color={c.sub} /></Pressable>
          <View style={{ alignItems: 'center' }}>
            <T v="h3">{win.label}</T>
            <T v="caption">{win.sub}</T>
          </View>
          <Pressable hitSlop={12} disabled={offset >= 0} onPress={() => setOffset((o) => Math.min(0, o + 1))} style={{ padding: 6 }}><Ionicons name="chevron-forward" size={22} color={offset >= 0 ? c.track : c.sub} /></Pressable>
        </Row>
      </Reveal>

      <Reveal i={3}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Stat label="Earned" value={money(s.income)} color={c.income} delta={pct(s.income, p.income)} />
          <Stat label="Spent" value={money(s.expense)} color={c.expense} delta={pct(s.expense, p.expense)} invert />
          <Stat label={s.net >= 0 ? 'Saved' : 'Overspent'} value={money(Math.abs(s.net))} />
          <Stat label="Savings rate" value={s.income > 0 ? `${Math.round(s.savingsRate * 100)}%` : '—'} />
        </View>
      </Reveal>

      <Section title="Cash flow" i={4}>
        <Card>
          <FlowBars buckets={buckets} />
          <Row gap={16} style={{ justifyContent: 'center', marginTop: 12 }}>
            <Row gap={5}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c.income }} /><T v="caption">Earned</T></Row>
            <Row gap={5}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: c.expense }} /><T v="caption">Spent</T></Row>
          </Row>
        </Card>
      </Section>

      {s.byCategory.length > 0 && (
        <Section title="Spending by category" i={5}>
          <Card style={{ gap: 14 }}>
            <Row gap={18} style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
              <Donut slices={s.byCategory.slice(0, 8).map((x) => ({ value: x.amount, color: x.color! }))} size={160} thickness={16} animKey={`${period}${offset}`}>
                <T v="caption">Spent</T>
                <T v="h3">{compactINR(s.expense)}</T>
              </Donut>
              <View style={{ flex: 1, minWidth: 170, gap: 8 }}>
                {s.byCategory.slice(0, 8).map((x) => (
                  <Pressable key={x.key} onPress={() => router.push({ pathname: '/transactions', params: { category: x.key } })}>
                    <Row gap={8}>
                      <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: x.color }} />
                      <T v="small" color={c.text} style={{ flex: 1 }} numberOfLines={1}>{x.label}</T>
                      <T v="small" color={c.text} style={{ fontFamily: font.bold }}>{Math.round((x.amount / Math.max(1, s.expense)) * 100)}%</T>
                    </Row>
                  </Pressable>
                ))}
              </View>
            </Row>
          </Card>
        </Section>
      )}

      <Section title="What your CA says" i={6}>
        <View style={{ gap: 10 }}>
          {insights.map((i) => (
            <Card key={i.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: toneColor[i.tone] + '22', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={toneIcon[i.tone]} size={18} color={toneColor[i.tone]} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <T v="bodyB">{i.title}</T>
                <T v="small">{i.body}</T>
              </View>
            </Card>
          ))}
        </View>
      </Section>

      {nws.base > 0 && (
        <Section title="50 / 30 / 20 check" i={7}>
          <Card style={{ gap: 14 }}>
            {[
              { label: 'Needs', hint: 'rent, groceries, bills, EMI', value: nws.need, target: 0.5, color: '#60A5FA' },
              { label: 'Wants', hint: 'eating out, shopping, fun', value: nws.want, target: 0.3, color: '#F472B6' },
              { label: 'Savings', hint: 'SIPs + money left over', value: nws.saving, target: 0.2, color: '#34D399' },
            ].map((r) => {
              const v = r.value / nws.base;
              const ok = r.label === 'Savings' ? v >= r.target : v <= r.target + 0.05;
              return (
                <View key={r.label} style={{ gap: 6 }}>
                  <Row between>
                    <T v="bodyB">{r.label} <T v="caption">{r.hint}</T></T>
                    <T v="bodyB" color={ok ? c.income : c.warn}>{Math.round(v * 100)}%</T>
                  </Row>
                  <Progress value={v} max={1} color={r.color} />
                  <T v="caption">Target {r.label === 'Savings' ? 'at least' : 'up to'} {r.target * 100}% · {money(r.value)}</T>
                </View>
              );
            })}
          </Card>
        </Section>
      )}

      {s.incomeByCategory.length > 0 && (
        <Section title="Where money came from" i={8}>
          <Card style={{ paddingVertical: 6 }}>
            {s.incomeByCategory.map((x, i) => (
              <View key={x.key}>
                {i > 0 && <Divider inset={48} />}
                <Row style={{ paddingVertical: 10 }}>
                  <CategoryIcon id={x.key as CategoryId} size={36} />
                  <T v="bodyB" style={{ flex: 1 }}>{x.label}</T>
                  <T v="bodyB" color={c.income}>+{money(x.amount)}</T>
                </Row>
              </View>
            ))}
          </Card>
        </Section>
      )}

      {merchants.length > 0 && (
        <Section title="Top places you paid" i={9}>
          <Card style={{ paddingVertical: 6 }}>
            {merchants.map((m, i) => (
              <View key={m.name}>
                {i > 0 && <Divider inset={48} />}
                <Row style={{ paddingVertical: 10 }}>
                  <CategoryIcon id={m.category} size={36} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyB" numberOfLines={1}>{m.name}</T>
                    <T v="caption">{m.count} payment{m.count > 1 ? 's' : ''}</T>
                  </View>
                  <T v="bodyB">{money(m.amount)}</T>
                </Row>
              </View>
            ))}
          </Card>
        </Section>
      )}

      {accounts.length > 0 && (
        <Section title="By account" i={10}>
          <Card style={{ gap: 12 }}>
            {accounts.map((a) => (
              <View key={a.key} style={{ gap: 6 }}>
                <Row between>
                  <T v="bodyB">{shortAccount({ bank: a.bank, accountLast4: a.last4, accountKind: a.kind })}</T>
                  <T v="small"><T v="small" color={c.income}>+{compactINR(a.inflow)}</T>  <T v="small" color={c.expense}>−{compactINR(a.outflow)}</T></T>
                </Row>
                <Progress value={a.outflow} max={Math.max(...accounts.map((x) => x.outflow), 1)} color={c.brand} height={6} />
              </View>
            ))}
          </Card>
        </Section>
      )}

      {recurring.length > 0 && (
        <Section title="Subscriptions & recurring" i={11}>
          <Card style={{ paddingVertical: 6 }}>
            {recurring.map((r, i) => (
              <View key={r.key}>
                {i > 0 && <Divider inset={48} />}
                <Row style={{ paddingVertical: 10 }}>
                  <CategoryIcon id={r.category} size={36} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyB" numberOfLines={1}>{r.name}</T>
                    <T v="caption">Seen in {r.months} months</T>
                  </View>
                  <T v="bodyB">{money(r.avgAmount)}<T v="caption">/mo</T></T>
                </Row>
              </View>
            ))}
          </Card>
        </Section>
      )}

      <Reveal i={12}>
        <Button title={`Export ${win.label} as CSV`} kind="secondary" icon="download-outline" onPress={() => exportCsv(inWin)} style={{ borderRadius: radius.md }} />
      </Reveal>
    </Screen>
  );
}
