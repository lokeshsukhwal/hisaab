import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useLedger } from '@/data/LedgerContext';
import {
  accountsSummary, ASSET_TYPES, avgMonthlyExpense, goalMonthly, investPlan, LIABILITY_TYPES, LIMIT_80C, netWorth, newId, tax80C,
  type Goal, type Holding,
} from '@/engine';
import { Button, Card, Chip, Divider, Ionicons, PressableScale, Progress, Reveal, Row, Screen, Section, T, compactINR, haptic, useMoney, type IconName } from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

const GOAL_ICONS: IconName[] = ['airplane', 'home', 'car', 'school', 'heart', 'phone-portrait', 'gift', 'umbrella'];

function HoldingForm({ kind, initial, onSave, onDelete, onCancel }: { kind: 'asset' | 'liability'; initial?: Holding; onSave: (h: Holding) => void; onDelete?: () => void; onCancel: () => void }) {
  const c = useTheme();
  const types = kind === 'asset' ? ASSET_TYPES : LIABILITY_TYPES;
  const [type, setType] = useState<string>(initial?.type ?? types[0].id);
  const [name, setName] = useState(initial?.name ?? '');
  const [value, setValue] = useState(initial ? String(initial.value) : '');
  const n = parseFloat(value.replace(/,/g, ''));
  const input = { backgroundColor: c.cardHi, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.sm, padding: 13, color: c.text, fontSize: 15, fontFamily: font.medium };
  return (
    <Animated.View entering={FadeIn}>
      <Card style={{ gap: 12, borderColor: c.brand + '55' }}>
        <T v="bodyB">{initial ? 'Update' : kind === 'asset' ? 'Add an investment or asset' : 'Add a loan'}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {types.map((t) => <Chip key={t.id} label={t.label} active={type === t.id} color={t.color} onPress={() => setType(t.id)} />)}
        </View>
        <TextInput value={name} onChangeText={setName} placeholder={kind === 'asset' ? 'e.g. Zerodha portfolio, SBI FD' : 'e.g. HDFC home loan'} placeholderTextColor={c.faint} style={input} />
        <TextInput value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder={kind === 'asset' ? 'Current value (₹)' : 'Amount still owed (₹)'} placeholderTextColor={c.faint} style={input} />
        <Row gap={8}>
          <Button title="Save" style={{ flex: 1 }} disabled={!(n >= 0) || !value} onPress={() => onSave({ id: initial?.id ?? newId(), name: name.trim() || types.find((t) => t.id === type)!.label, type: type as Holding['type'], value: n, updatedAt: Date.now() })} />
          {onDelete && <Button title="Delete" kind="danger" onPress={onDelete} />}
          <Button title="Cancel" kind="ghost" onPress={onCancel} />
        </Row>
      </Card>
    </Animated.View>
  );
}

function GoalForm({ onSave, onCancel }: { onSave: (g: Goal) => void; onCancel: () => void }) {
  const c = useTheme();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [months, setMonths] = useState(12);
  const [icon, setIcon] = useState<IconName>('airplane');
  const n = parseFloat(target.replace(/,/g, ''));
  const input = { backgroundColor: c.cardHi, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.sm, padding: 13, color: c.text, fontSize: 15, fontFamily: font.medium };
  return (
    <Animated.View entering={FadeIn}>
      <Card style={{ gap: 12, borderColor: c.brand + '55' }}>
        <T v="bodyB">New savings goal</T>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {GOAL_ICONS.map((g) => (
            <PressableScale key={g} onPress={() => setIcon(g)} style={{ width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: icon === g ? c.brand : c.cardHi }}>
              <Ionicons name={g} size={18} color={icon === g ? '#fff' : c.sub} />
            </PressableScale>
          ))}
        </Row>
        <TextInput value={name} onChangeText={setName} placeholder="e.g. Goa trip, new bike" placeholderTextColor={c.faint} style={input} />
        <TextInput value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="Target amount (₹)" placeholderTextColor={c.faint} style={input} />
        <T v="small">By when?</T>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {[3, 6, 12, 24, 36, 60].map((m) => <Chip key={m} label={m < 12 ? `${m} months` : `${m / 12} yr${m > 12 ? 's' : ''}`} active={months === m} onPress={() => setMonths(m)} />)}
        </Row>
        <Row gap={8}>
          <Button title="Create goal" style={{ flex: 1 }} disabled={!(n > 0) || !name.trim()} onPress={() => onSave({ id: newId(), name: name.trim(), target: n, saved: 0, deadline: Date.now() + months * 30.44 * 86400e3, icon, createdAt: Date.now() })} />
          <Button title="Cancel" kind="ghost" onPress={onCancel} />
        </Row>
      </Card>
    </Animated.View>
  );
}

export default function Wealth() {
  const c = useTheme();
  const money = useMoney();
  const { state, update } = useLedger();
  const [form, setForm] = useState<null | { kind: 'asset' | 'liability'; h?: Holding }>(null);
  const [goalForm, setGoalForm] = useState(false);
  const [addTo, setAddTo] = useState<string | null>(null);
  const [addAmt, setAddAmt] = useState('');
  const now = Date.now();

  const bank = useMemo(() => accountsSummary(state.transactions).filter((a) => a.kind === 'bank' && a.balance !== undefined), [state.transactions]);
  const bankTotal = bank.reduce((s, a) => s + (a.balance ?? 0), 0);
  const nw = netWorth(bankTotal, state.assets, state.liabilities);
  const cardDue = state.upcoming.filter((u) => u.kind === 'card_due' && u.dueDate > now - 86400e3).reduce((s, u) => s + u.amount, 0);
  const plan = useMemo(() => investPlan(state.transactions, bankTotal, state.persona, cardDue), [state.transactions, bankTotal, state.persona, cardDue]);
  const tax = useMemo(() => tax80C(state.transactions), [state.transactions]);
  const exp = useMemo(() => avgMonthlyExpense(state.transactions), [state.transactions]);
  const allTypes = [...ASSET_TYPES, ...LIABILITY_TYPES];
  const meta = (t: string) => allTypes.find((x) => x.id === t) ?? ASSET_TYPES[ASSET_TYPES.length - 1];

  const saveHolding = (kind: 'asset' | 'liability', h: Holding) => {
    const key = kind === 'asset' ? 'assets' : 'liabilities';
    const list = state[key];
    update({ [key]: list.some((x) => x.id === h.id) ? list.map((x) => (x.id === h.id ? h : x)) : [...list, h] });
    haptic('success');
    setForm(null);
  };

  return (
    <Screen padTop={false}>
      <Reveal i={0}>
        <View style={{ borderRadius: radius.xl, overflow: 'hidden' }}>
          <LinearGradient colors={[c.heroA, c.heroB, c.heroC]} locations={[0, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: 20, gap: 12 }}>
            <T v="small" color={c.onHeroSub}>Net worth</T>
            <T v="display" color={c.onHero}>{money(nw.net)}</T>
            <Row gap={0} style={{ backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: radius.md, padding: 12 }}>
              <View style={{ flex: 1 }}><T v="caption" color={c.onHeroSub}>What you own</T><T v="bodyB" color={c.onHero}>{money(nw.assets)}</T></View>
              <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.15)', paddingLeft: 12 }}><T v="caption" color={c.onHeroSub}>What you owe</T><T v="bodyB" color={c.onHero}>{money(nw.liabilities)}</T></View>
            </Row>
          </LinearGradient>
        </View>
      </Reveal>

      <Section title="What you own" action="+ Add" onAction={() => setForm({ kind: 'asset' })} i={1}>
        {form?.kind === 'asset' && <HoldingForm kind="asset" initial={form.h} onSave={(h) => saveHolding('asset', h)} onDelete={form.h ? () => { update({ assets: state.assets.filter((x) => x.id !== form.h!.id) }); setForm(null); } : undefined} onCancel={() => setForm(null)} />}
        <Card style={{ paddingVertical: 4 }}>
          {bank.map((a, i) => (
            <View key={a.key}>
              {i > 0 && <Divider inset={48} />}
              <Row style={{ paddingVertical: 11 }}>
                <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: '#60A5FA22', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="business" size={17} color="#60A5FA" /></View>
                <View style={{ flex: 1 }}><T v="bodyB">{a.bank}{a.last4 ? ` ••${a.last4}` : ''}</T><T v="caption">Bank balance · auto from SMS</T></View>
                <T v="bodyB">{money(a.balance ?? 0)}</T>
              </Row>
            </View>
          ))}
          {state.assets.map((h, i) => (
            <PressableScale key={h.id} onPress={() => setForm({ kind: 'asset', h })}>
              {(i > 0 || bank.length > 0) && <Divider inset={48} />}
              <Row style={{ paddingVertical: 11 }}>
                <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: meta(h.type).color + '22', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={meta(h.type).icon as IconName} size={17} color={meta(h.type).color} /></View>
                <View style={{ flex: 1 }}><T v="bodyB">{h.name}</T><T v="caption">{meta(h.type).label} · tap to update</T></View>
                <T v="bodyB">{money(h.value)}</T>
              </Row>
            </PressableScale>
          ))}
          {!bank.length && !state.assets.length && <T v="sub" style={{ paddingVertical: 14 }}>Add your FDs, mutual funds, stocks, gold or PF to see your full net worth.</T>}
        </Card>
      </Section>

      <Section title="What you owe" action="+ Add" onAction={() => setForm({ kind: 'liability' })} i={2}>
        {form?.kind === 'liability' && <HoldingForm kind="liability" initial={form.h} onSave={(h) => saveHolding('liability', h)} onDelete={form.h ? () => { update({ liabilities: state.liabilities.filter((x) => x.id !== form.h!.id) }); setForm(null); } : undefined} onCancel={() => setForm(null)} />}
        <Card style={{ paddingVertical: 4 }}>
          {state.liabilities.map((h, i) => (
            <PressableScale key={h.id} onPress={() => setForm({ kind: 'liability', h })}>
              {i > 0 && <Divider inset={48} />}
              <Row style={{ paddingVertical: 11 }}>
                <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: meta(h.type).color + '22', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={meta(h.type).icon as IconName} size={17} color={meta(h.type).color} /></View>
                <View style={{ flex: 1 }}><T v="bodyB">{h.name}</T><T v="caption">{meta(h.type).label}</T></View>
                <T v="bodyB" color={c.expense}>{money(h.value)}</T>
              </Row>
            </PressableScale>
          ))}
          {!state.liabilities.length && <T v="sub" style={{ paddingVertical: 14 }}>No loans added. Home, car or personal loans go here.</T>}
        </Card>
      </Section>

      <Section title="Goals" action="+ New goal" onAction={() => setGoalForm(true)} i={3}>
        {goalForm && <GoalForm onSave={(g) => { update({ goals: [...state.goals, g] }); haptic('success'); setGoalForm(false); }} onCancel={() => setGoalForm(false)} />}
        {state.goals.map((g) => {
          const pct = g.target ? g.saved / g.target : 0;
          return (
            <Card key={g.id} style={{ gap: 10 }}>
              <Row>
                <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: c.brandSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={g.icon as IconName} size={19} color={c.brand} /></View>
                <View style={{ flex: 1 }}>
                  <T v="bodyB">{g.name}</T>
                  <T v="caption">{pct >= 1 ? 'Reached 🎉' : `Save ${money(goalMonthly(g))}/month · by ${new Date(g.deadline).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}`}</T>
                </View>
                <T v="bodyB">{compactINR(g.saved)} / {compactINR(g.target)}</T>
              </Row>
              <Progress value={g.saved} max={g.target} color={pct >= 1 ? c.income : c.brand} />
              {addTo === g.id ? (
                <Row gap={8}>
                  <TextInput value={addAmt} onChangeText={setAddAmt} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={c.faint} autoFocus style={{ flex: 1, backgroundColor: c.cardHi, borderRadius: radius.sm, padding: 11, color: c.text, fontFamily: font.semibold }} />
                  <Button title="Add" onPress={() => { const n = parseFloat(addAmt); if (n) update({ goals: state.goals.map((x) => (x.id === g.id ? { ...x, saved: x.saved + n } : x)) }); setAddTo(null); setAddAmt(''); haptic('success'); }} />
                  <Button title="Delete" kind="danger" onPress={() => { update({ goals: state.goals.filter((x) => x.id !== g.id) }); setAddTo(null); }} />
                </Row>
              ) : (
                <PressableScale onPress={() => setAddTo(g.id)}><T v="small" color={c.brand} style={{ fontFamily: font.bold }}>+ Add money to this goal</T></PressableScale>
              )}
            </Card>
          );
        })}
        {!state.goals.length && !goalForm && <Card><T v="sub">Set a goal — a trip, a bike, a house down-payment — and Hisaab tells you how much to save each month.</T></Card>}
      </Section>

      <Section title="Your money plan" i={4}>
        <Card style={{ gap: 14 }}>
          <View style={{ gap: 6 }}>
            <Row between><T v="small">Emergency fund ({state.persona === 'business' || state.persona === 'farmer' ? 9 : 6} months of spend)</T><T v="small" color={c.text} style={{ fontFamily: font.bold }}>{compactINR(plan.emergencyHave)} / {compactINR(plan.emergencyTarget)}</T></Row>
            <Progress value={plan.emergencyHave} max={Math.max(1, plan.emergencyTarget)} color={plan.emergencyHave >= plan.emergencyTarget ? c.income : c.warn} />
            <T v="caption">Based on average spending of {money(exp)} a month. Free cash each month: {money(plan.monthlySurplus)}.</T>
          </View>
          <Divider inset={0} />
          {plan.steps.map((s, i) => (
            <Row key={s.title} gap={12} style={{ alignItems: 'flex-start' }}>
              <View style={{ width: 26, height: 26, borderRadius: 9, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }}><T v="caption" color="#fff">{i + 1}</T></View>
              <View style={{ flex: 1, gap: 2 }}><T v="bodyB">{s.title}</T><T v="small">{s.body}</T></View>
            </Row>
          ))}
          <Button title="Ask Hisaab where to invest" icon="sparkles" kind="secondary" onPress={() => router.push('/ask')} />
          <T v="caption">General guidance based on your own numbers, not personalised investment advice. Market returns are not guaranteed.</T>
        </Card>
      </Section>

      <Section title={`Tax saving · Section 80C · ${tax.fy}`} i={5}>
        <Card style={{ gap: 8 }}>
          <Row between><T v="bodyB">{money(tax.used)} used</T><T v="small">{money(tax.left)} left of {compactINR(LIMIT_80C)}</T></Row>
          <Progress value={tax.used} max={LIMIT_80C} color={c.income} />
          <T v="caption">Counted automatically from ELSS, PPF, NSC and life-insurance payments. Applies under the old tax regime only.</T>
        </Card>
      </Section>
    </Screen>
  );
}
