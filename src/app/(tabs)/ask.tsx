import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import Animated, { FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askCloud, isCloudConfigured } from '@/data/cloud';
import { useLedger } from '@/data/LedgerContext';
import { ask, findRecurring, inRange, periodWindow, summarize, SUGGESTED_QUESTIONS, type Answer, type Transaction } from '@/engine';
import { BrandMark } from '@/ui/BrandMark';
import { Glow, Ionicons, PressableScale, Row, T, haptic, useMoney } from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

interface Msg { id: number; role: 'me' | 'ai'; text: string; answer?: Answer }

function Dot({ d }: { d: number }) {
  const c = useTheme();
  const y = useSharedValue(0);
  useEffect(() => { y.value = withDelay(d, withRepeat(withSequence(withTiming(-5, { duration: 260 }), withTiming(0, { duration: 260 })), -1)); }, [y, d]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.brand }, a]} />;
}

/** Aggregated numbers only — this is all a cloud model would ever see. */
function financeSummary(tx: Transaction[]): string {
  const now = Date.now();
  const lines: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const w = periodWindow('month', now, -i);
    const s = summarize(inRange(tx, w.from, w.to));
    if (!s.count) continue;
    lines.push(`${w.label} ${w.sub}: income ₹${Math.round(s.income)}, spent ₹${Math.round(s.expense)}; ` + s.byCategory.slice(0, 8).map((c) => `${c.label} ₹${Math.round(c.amount)}`).join(', '));
  }
  const rec = findRecurring(tx).slice(0, 8).map((r) => `${r.name} ₹${r.avgAmount}/mo`).join(', ');
  if (rec) lines.push(`Recurring: ${rec}`);
  return lines.join('\n');
}

export default function Ask() {
  const c = useTheme();
  const money = useMoney();
  const insets = useSafeAreaInsets();
  const { state } = useLedger();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const id = useRef(1);
  const name = state.name || state.profile?.name?.split(' ')[0];

  const send = async (text: string) => {
    const qtext = text.trim();
    if (!qtext || thinking) return;
    haptic('light');
    setInput('');
    setMsgs((m) => [...m, { id: id.current++, role: 'me', text: qtext }]);
    setThinking(true);
    const ctx = { now: Date.now(), persona: state.persona, budgets: state.budgets, savingsGoalPct: state.savingsGoalPct, upcoming: state.upcoming };
    let answer: Answer = ask(qtext, state.transactions, ctx);
    const openEnded = /\b(why|should i|plan|explain|what if|recommend|invest|strategy|advise|goal)\b/i.test(qtext);
    if (openEnded && isCloudConfigured && state.profile && state.profile.provider !== 'guest') {
      const cloud = await askCloud(qtext, financeSummary(state.transactions), ctx).catch(() => null);
      if (cloud) answer = { ...answer, text: cloud.text, items: undefined };
    } else {
      await new Promise((r) => setTimeout(r, 450)); // a beat, so it feels considered
    }
    setThinking(false);
    haptic('success');
    setMsgs((m) => [...m, { id: id.current++, role: 'ai', text: answer.text, answer }]);
  };

  useEffect(() => { setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 80); }, [msgs, thinking]);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.bg }}>
      <Glow />
      <ScrollView ref={scroller} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 20, paddingBottom: 24, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Animated.View entering={FadeInDown.springify().damping(18)} style={{ alignItems: 'center', gap: 10, paddingVertical: msgs.length ? 4 : 24 }}>
          <BrandMark size={msgs.length ? 40 : 68} />
          <T v={msgs.length ? 'h3' : 'h1'} center>{msgs.length ? 'Ask Hisaab' : `Hi${name ? ' ' + name : ''}, ask me anything`}</T>
          {!msgs.length && <T v="sub" center style={{ maxWidth: 320 }}>About your spending, income, bills or savings — by day, week, month, quarter or year.</T>}
        </Animated.View>

        {!msgs.length && (
          <View style={{ gap: 8 }}>
            {SUGGESTED_QUESTIONS.map((s, i) => (
              <Animated.View key={s} entering={FadeInDown.delay(120 + i * 45).springify().damping(18)}>
                <PressableScale onPress={() => send(s)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke }}>
                  <Ionicons name="sparkles-outline" size={16} color={c.brand} />
                  <T v="sub" color={c.text} style={{ flex: 1 }}>{s}</T>
                  <Ionicons name="arrow-forward" size={15} color={c.faint} />
                </PressableScale>
              </Animated.View>
            ))}
          </View>
        )}

        {msgs.map((m) => m.role === 'me' ? (
          <Animated.View key={m.id} entering={FadeInUp.springify().damping(18)} style={{ alignSelf: 'flex-end', maxWidth: '84%', borderRadius: 20, borderBottomRightRadius: 6, overflow: 'hidden' }}>
            <LinearGradient colors={[c.brand, c.mode === 'dark' ? '#5B47E6' : '#5440E0']} style={{ paddingHorizontal: 15, paddingVertical: 11 }}>
              <T v="body" color="#fff">{m.text}</T>
            </LinearGradient>
          </Animated.View>
        ) : (
          <Animated.View key={m.id} entering={FadeInUp.springify().damping(18)} style={{ alignSelf: 'flex-start', maxWidth: '94%', gap: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, padding: 15, borderRadius: 20, borderBottomLeftRadius: 6 }}>
            <T v="body">{m.text}</T>
            {m.answer?.figures && (
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                {m.answer.figures.map((f) => (
                  <View key={f.label} style={{ flexGrow: 1, minWidth: 110, padding: 11, borderRadius: radius.sm, backgroundColor: f.tone === 'in' ? c.incomeSoft : f.tone === 'out' ? c.expenseSoft : c.cardHi }}>
                    <T v="caption">{f.label}</T>
                    <T v="h3" color={f.tone === 'in' ? c.income : f.tone === 'out' ? c.expense : c.text}>{state.hideAmounts && f.value.startsWith('₹') ? '₹ • • •' : f.value}</T>
                  </View>
                ))}
              </Row>
            )}
            {m.answer?.items && m.answer.items.length > 0 && (
              <View style={{ gap: 9, paddingTop: 2 }}>
                {m.answer.items.map((it, i) => (
                  <Row key={i} between>
                    <View style={{ flex: 1 }}>
                      <T v="sub" color={c.text} numberOfLines={it.amount > 0 ? 1 : 2} style={{ fontFamily: font.semibold }}>{it.title}</T>
                      <T v="caption">{it.sub}</T>
                    </View>
                    {it.amount > 0 && <T v="sub" color={it.type === 'credit' ? c.income : c.text} style={{ fontFamily: font.bold }}>{money(it.amount)}</T>}
                  </Row>
                ))}
              </View>
            )}
            {m.answer?.followUps && (
              <Row gap={6} style={{ flexWrap: 'wrap' }}>
                {m.answer.followUps.map((f) => (
                  <PressableScale key={f} onPress={() => send(f)} style={{ paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: c.brandSoft }}>
                    <T v="caption" color={c.brand}>{f}</T>
                  </PressableScale>
                ))}
              </Row>
            )}
          </Animated.View>
        ))}
        {thinking && (
          <Animated.View entering={FadeInUp} style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 6, backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, paddingHorizontal: 16, paddingVertical: 15, borderRadius: 18 }}>
            <Dot d={0} /><Dot d={120} /><Dot d={240} />
          </Animated.View>
        )}
        {!state.transactions.length && <T v="small" center>Tip: load sample data from Me → Your data to try questions.</T>}
      </ScrollView>

      <View style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12) + 82, paddingTop: 8, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <Row gap={8} style={{ backgroundColor: c.card, borderRadius: 22, borderWidth: 1, borderColor: c.strokeHi, paddingLeft: 16, paddingRight: 6, paddingVertical: 6 }}>
          <TextInput value={input} onChangeText={setInput} onSubmitEditing={() => send(input)} returnKeyType="send" placeholder="Ask about your money…" placeholderTextColor={c.faint} style={{ flex: 1, color: c.text, fontSize: 15, fontFamily: font.medium, paddingVertical: 8 }} />
          <PressableScale onPress={() => send(input)} disabled={!input.trim()} style={{ width: 40, height: 40, borderRadius: 15, overflow: 'hidden' }}>
            <LinearGradient colors={['#9D8CFF', '#18B7A8']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="arrow-up" size={20} color="#fff" />
            </LinearGradient>
          </PressableScale>
        </Row>
      </View>
    </KeyboardAvoidingView>
  );
}

