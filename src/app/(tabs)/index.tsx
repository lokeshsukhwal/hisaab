import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLedger } from '@/data/LedgerContext';
import {
  accountsSummary, buildInsights, categoryMeta, inRange, isExpense, monthBounds, periodBuckets, periodWindow, PERIODS,
  safeToSpendPerDay, summarize, type CategoryId, type Period,
} from '@/engine';
import { AccountCard } from '@/ui/AccountCard';
import { AreaLine, Donut } from '@/ui/charts';
import {
  AnimatedMoney, Button, Card, CategoryIcon, Divider, Empty, Glow, IconButton, Ionicons, PressableScale, Progress, Reveal,
  Row, Section, Segmented, T, TxnRow, compactINR, fmtDate, useMoney, type IconName,
} from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

function QuickAction({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <PressableScale onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 7 }}>
      <View style={{ width: 54, height: 54, borderRadius: 19, backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <T v="caption" color={c.sub}>{label}</T>
    </PressableScale>
  );
}

export default function Home() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const money = useMoney();
  const { state, update, syncNow, syncing, loadDemo } = useLedger();
  const [period, setPeriod] = useState<Period>('month');
  const [offset, setOffset] = useState(0);
  const [heroW, setHeroW] = useState(0);
  const now = Date.now();
  const tx = state.transactions;

  const win = useMemo(() => periodWindow(period, now, offset), [period, offset]);
  // compare like with like: the same number of elapsed days in the previous period
  const prevWin = useMemo(() => { const w = periodWindow(period, now, offset - 1); return offset === 0 ? { ...w, to: Math.min(w.to, w.from + (now - periodWindow(period, now, 0).from)) } : w; }, [period, offset]);
  const cur = useMemo(() => summarize(inRange(tx, win.from, win.to)), [tx, win]);
  const prev = useMemo(() => summarize(inRange(tx, prevWin.from, prevWin.to)), [tx, prevWin]);
  const buckets = useMemo(() => periodBuckets(tx, period, win), [tx, period, win]);
  const cumulative = useMemo(() => { let s = 0; return buckets.filter((b) => b.start <= now).map((b) => (s += b.expense)); }, [buckets]);
  const safe = useMemo(() => safeToSpendPerDay(tx, now, state.savingsGoalPct), [tx, state.savingsGoalPct]);
  const accounts = useMemo(() => accountsSummary(tx).filter((a) => a.kind !== 'app'), [tx]);
  const monthAcc = useMemo(() => { const b = monthBounds(now); return new Map(accountsSummary(inRange(tx, b.from, b.to)).map((a) => [a.key, a])); }, [tx]);
  const insights = useMemo(() => buildInsights(tx, state.persona, now).filter((i) => i.id !== 'tip').slice(0, 2), [tx, state.persona]);
  const upcoming = state.upcoming.filter((u) => u.dueDate > now - 86400e3).slice(0, 6);
  const recent = useMemo(() => inRange(tx, win.from, win.to).slice(0, 6), [tx, win]);
  const rawDelta = prev.expense > 0 ? Math.round(((cur.expense - prev.expense) / prev.expense) * 100) : null;
  const delta = rawDelta !== null && Math.abs(rawDelta) <= 300 ? rawDelta : null; // hide meaningless jumps (e.g. no history yet)
  const name = state.name || state.profile?.name?.split(' ')[0] || '';

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Glow />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: 130, paddingHorizontal: 20, gap: 18, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={syncing} onRefresh={() => { syncNow().catch(() => {}); }} tintColor={c.brand} />}>
        {/* Header */}
        <Reveal i={0}>
          <Row between>
            <Row gap={12}>
              <Pressable onPress={() => router.push('/settings')}>
                {state.profile?.avatar ? (
                  <Image source={{ uri: state.profile.avatar }} style={{ width: 44, height: 44, borderRadius: 16 }} />
                ) : (
                  <LinearGradient colors={['#9D8CFF', '#18B7A8']} style={{ width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}>
                    <T v="h3" color="#fff">{(name || 'H')[0].toUpperCase()}</T>
                  </LinearGradient>
                )}
              </Pressable>
              <View>
                <T v="small">{greet()}</T>
                <T v="h2">{name || 'Welcome'}</T>
              </View>
            </Row>
            <Row gap={8}>
              <IconButton icon={state.hideAmounts ? 'eye-off-outline' : 'eye-outline'} onPress={() => update({ hideAmounts: !state.hideAmounts })} />
              <IconButton icon="add" onPress={() => router.push('/add')} />
            </Row>
          </Row>
        </Reveal>

        <Reveal i={1}>
          <Segmented options={PERIODS.map((p) => ({ id: p.id, label: p.label }))} value={period} onChange={(p) => { setPeriod(p); setOffset(0); }} />
        </Reveal>

        {/* Hero */}
        <Reveal i={2}>
          <View style={{ borderRadius: radius.xl, overflow: 'hidden', shadowColor: c.brand, shadowOpacity: 0.35, shadowRadius: 30, shadowOffset: { width: 0, height: 16 }, elevation: 12 }} onLayout={(e) => setHeroW(e.nativeEvent.layout.width - 40)}>
            <LinearGradient colors={[c.heroA, c.heroB, c.heroC]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20, gap: 14 }}>
              <View style={{ position: 'absolute', top: -80, right: -60, width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.09)' }} />
              <Row between>
                <Pressable hitSlop={12} onPress={() => setOffset((o) => o - 1)}><Ionicons name="chevron-back" size={20} color={c.onHeroSub} /></Pressable>
                <View style={{ alignItems: 'center' }}>
                  <T v="bodyB" color={c.onHero}>{win.label}</T>
                  <T v="caption" color={c.onHeroSub}>{win.sub}</T>
                </View>
                <Pressable hitSlop={12} disabled={offset >= 0} onPress={() => setOffset((o) => Math.min(0, o + 1))}><Ionicons name="chevron-forward" size={20} color={offset >= 0 ? 'rgba(255,255,255,0.25)' : c.onHeroSub} /></Pressable>
              </Row>
              <View>
                <T v="small" color={c.onHeroSub}>Total spent</T>
                <Row gap={10} style={{ alignItems: 'flex-end' }}>
                  <AnimatedMoney value={cur.expense} v="display" color={c.onHero} />
                  {delta !== null && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.16)', marginBottom: 8 }}>
                      <Ionicons name={delta > 0 ? 'arrow-up' : 'arrow-down'} size={11} color="#fff" />
                      <T v="caption" color="#fff">{Math.abs(delta)}%</T>
                    </View>
                  )}
                </Row>
              </View>
              <AreaLine values={cumulative.length > 1 ? cumulative : [0, 0]} width={heroW} height={64} animKey={`${period}${offset}${cur.expense}`} />
              <View style={{ flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: radius.md, padding: 12 }}>
                {[
                  { k: 'Money in', v: money(cur.income), i: 'arrow-down-circle' as IconName },
                  { k: cur.net >= 0 ? 'Saved' : 'Overspent', v: money(Math.abs(cur.net)), i: 'leaf' as IconName },
                  offset === 0 && (period === 'month' || period === 'day' || period === 'week')
                    ? { k: 'Safe / day', v: money(safe.perDay), i: 'shield-checkmark' as IconName }
                    : { k: 'Payments', v: String(cur.count), i: 'swap-vertical' as IconName },
                ].map((s, idx) => (
                  <View key={s.k} style={{ flex: 1, gap: 3, borderLeftWidth: idx ? 1 : 0, borderLeftColor: 'rgba(255,255,255,0.15)', paddingLeft: idx ? 12 : 0 }}>
                    <Row gap={4}><Ionicons name={s.i} size={12} color={c.onHeroSub} /><T v="caption" color={c.onHeroSub}>{s.k}</T></Row>
                    <T v="bodyB" color={c.onHero} style={{ fontFamily: font.bold }} numberOfLines={1}>{s.v}</T>
                  </View>
                ))}
              </View>
            </LinearGradient>
          </View>
        </Reveal>

        <Reveal i={3}>
          <Row gap={4}>
            <QuickAction icon="add-circle" label="Add" color={c.brand} onPress={() => router.push('/add')} />
            <QuickAction icon="sparkles" label="Ask AI" color="#F472B6" onPress={() => router.push('/ask')} />
            <QuickAction icon="card" label="Cards" color="#F59E0B" onPress={() => router.push('/cards')} />
            <QuickAction icon="trending-up" label="Wealth" color={c.brand2} onPress={() => router.push('/wealth')} />
          </Row>
        </Reveal>

        {!tx.length ? (
          <Reveal i={4}>
            <Empty icon="sparkles" title="Waiting for your first payment" body="Make any UPI payment — it will appear here by itself. Or explore with 3 months of sample data." action={<Button title="Load sample data" icon="flask" onPress={loadDemo} style={{ marginTop: 8, alignSelf: 'stretch' }} />} />
          </Reveal>
        ) : (
          <>
            {upcoming.length > 0 && (
              <Section title="Coming up" i={4}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 20 }} style={{ marginHorizontal: -20, paddingLeft: 20 }}>
                  {upcoming.map((u) => {
                    const days = Math.ceil((u.dueDate - now) / 86400e3);
                    const urgent = days <= 2;
                    return (
                      <Card key={u.id} style={{ width: 190, gap: 6 }}>
                        <Row between>
                          <Ionicons name={u.kind === 'card_due' ? 'card' : 'repeat'} size={18} color={urgent ? c.expense : c.warn} />
                          <T v="caption" color={urgent ? c.expense : c.warn}>{days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}</T>
                        </Row>
                        <T v="bodyB" numberOfLines={1}>{u.name}</T>
                        <T v="h3">{money(u.amount)}</T>
                        <T v="caption">Due {fmtDate(u.dueDate)}{u.minDue ? ` · min ${compactINR(u.minDue)}` : ''}</T>
                      </Card>
                    );
                  })}
                </ScrollView>
              </Section>
            )}

            {accounts.length > 0 && (
              <Section title="Accounts & cards" action="See all" onAction={() => router.push('/accounts')} i={5}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 20 }} style={{ marginHorizontal: -20, paddingLeft: 20 }}>
                  {accounts.map((a) => <AccountCard key={a.key} a={a} month={monthAcc.get(a.key)} />)}
                </ScrollView>
              </Section>
            )}

            {insights.length > 0 && (
              <Reveal i={6}>
                <Card onPress={() => router.push('/reports')} style={{ gap: 12, borderColor: c.brand + '40' }}>
                  <Row gap={8}>
                    <LinearGradient colors={['#9D8CFF', '#18B7A8']} style={{ width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="sparkles" size={14} color="#fff" />
                    </LinearGradient>
                    <T v="bodyB" style={{ fontFamily: font.bold }}>Hisaab noticed</T>
                  </Row>
                  {insights.map((i) => (
                    <View key={i.id} style={{ gap: 2 }}>
                      <T v="bodyB" color={i.tone === 'warn' ? c.warn : i.tone === 'good' ? c.income : c.text}>{i.title}</T>
                      <T v="small">{i.body}</T>
                    </View>
                  ))}
                </Card>
              </Reveal>
            )}

            <Section title="Where it went" action="Budgets" onAction={() => router.push('/budgets')} i={7}>
              <Card style={{ gap: 18 }}>
                {cur.byCategory.length === 0 ? (
                  <T v="sub">No spending in this period.</T>
                ) : (
                  <>
                    <View style={{ alignItems: 'center' }}>
                      <Donut slices={cur.byCategory.slice(0, 7).map((s) => ({ value: s.amount, color: s.color! }))} size={190} thickness={20} animKey={`${period}${offset}`}>
                        <T v="caption">{cur.byCategory.length} categories</T>
                        <T v="h2">{compactINR(cur.expense)}</T>
                      </Donut>
                    </View>
                    {cur.byCategory.slice(0, 6).map((s) => {
                      const budget = period === 'month' ? state.budgets[s.key as CategoryId] : undefined;
                      const over = budget !== undefined && s.amount > budget;
                      return (
                        <PressableScale key={s.key} onPress={() => router.push({ pathname: '/transactions', params: { category: s.key } })} style={{ gap: 8 }}>
                          <Row>
                            <CategoryIcon id={s.key as CategoryId} size={36} />
                            <View style={{ flex: 1 }}>
                              <T v="bodyB">{s.label}</T>
                              <T v="caption">{s.count} payment{s.count > 1 ? 's' : ''} · {Math.round((s.amount / Math.max(1, cur.expense)) * 100)}%</T>
                            </View>
                            <T v="bodyB" style={{ fontFamily: font.bold }}>{money(s.amount)}</T>
                          </Row>
                          <Progress value={s.amount} max={budget ?? cur.byCategory[0].amount} color={over ? c.expense : categoryMeta(s.key as CategoryId).color} height={6} />
                          {budget !== undefined && <T v="caption" color={over ? c.expense : c.sub}>{over ? `${money(s.amount - budget)} over budget` : `${money(budget - s.amount)} left of ${money(budget)}`}</T>}
                        </PressableScale>
                      );
                    })}
                  </>
                )}
              </Card>
            </Section>

            <Section title="Recent" action="See all" onAction={() => router.push('/transactions')} i={8}>
              <Card style={{ paddingVertical: 4 }}>
                {recent.length === 0 && <T v="sub" style={{ paddingVertical: 14 }}>Nothing in this period.</T>}
                {recent.map((t, i) => (
                  <View key={t.id}>
                    {i > 0 && <Divider />}
                    <TxnRow t={t} onPress={() => router.push({ pathname: '/txn/[id]', params: { id: t.id } })} />
                  </View>
                ))}
              </Card>
            </Section>
            {tx.filter(isExpense).length > 0 && <T v="caption" center color={c.faint}>Pull down to sync · {tx.length} transactions tracked automatically</T>}
          </>
        )}
      </ScrollView>
    </View>
  );
}
