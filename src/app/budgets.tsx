import { useMemo } from 'react';
import { TextInput, View } from 'react-native';

import { useLedger } from '@/data/LedgerContext';
import { EXPENSE_CATEGORIES, inRange, monthBounds, summarize, type CategoryId } from '@/engine';
import { Card, CategoryIcon, Progress, Reveal, Row, Screen, T, useMoney } from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

export default function Budgets() {
  const c = useTheme();
  const money = useMoney();
  const { state, update } = useLedger();
  const spent = useMemo(() => { const b = monthBounds(Date.now()); return new Map(summarize(inRange(state.transactions, b.from, b.to)).byCategory.map((s) => [s.key, s.amount])); }, [state.transactions]);
  const avg3 = useMemo(() => {
    const out = new Map<string, number>();
    for (let i = 1; i <= 3; i++) {
      const b = monthBounds(Date.now(), -i);
      for (const s of summarize(inRange(state.transactions, b.from, b.to)).byCategory) out.set(s.key, (out.get(s.key) ?? 0) + s.amount / 3);
    }
    return out;
  }, [state.transactions]);
  const setBudget = (id: CategoryId, v: string) => {
    const n = parseInt(v.replace(/[^0-9]/g, ''), 10);
    const budgets = { ...state.budgets };
    if (!n) delete budgets[id]; else budgets[id] = n;
    update({ budgets });
  };
  const sorted = [...EXPENSE_CATEGORIES].sort((a, b) => (avg3.get(b.id) ?? 0) + (spent.get(b.id) ?? 0) - ((avg3.get(a.id) ?? 0) + (spent.get(a.id) ?? 0)));

  return (
    <Screen padTop={false}>
      <T v="sub">Set a monthly limit for any category. You'll get an alert at 80% and when you cross it. The hint is your 3-month average.</T>
      {sorted.map((cat, i) => {
        const b = state.budgets[cat.id];
        const s = spent.get(cat.id) ?? 0;
        const a = avg3.get(cat.id);
        return (
          <Reveal key={cat.id} i={i}>
            <Card style={{ gap: 10 }}>
              <Row>
                <CategoryIcon id={cat.id} size={38} />
                <View style={{ flex: 1 }}>
                  <T v="bodyB">{cat.label}</T>
                  <T v="caption">{money(s)} this month{a ? ` · avg ${money(a)}` : ''}</T>
                </View>
                <TextInput defaultValue={b ? String(b) : ''} onChangeText={(v) => setBudget(cat.id, v)} keyboardType="number-pad" placeholder={a ? String(Math.ceil(a / 500) * 500) : 'No limit'} placeholderTextColor={c.faint} style={{ width: 104, textAlign: 'right', borderWidth: 1, borderColor: c.stroke, backgroundColor: c.cardHi, borderRadius: radius.sm, paddingVertical: 9, paddingHorizontal: 11, color: c.text, fontSize: 15, fontFamily: font.bold }} />
              </Row>
              {b ? <Progress value={s} max={b} color={s > b ? c.expense : cat.color} height={6} /> : null}
            </Card>
          </Reveal>
        );
      })}
    </Screen>
  );
}
