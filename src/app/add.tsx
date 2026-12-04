import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { useLedger } from '@/data/LedgerContext';
import { categorize, EXPENSE_CATEGORIES, INCOME_CATEGORIES, parseSms, type CategoryId, type Transaction, type TxnType } from '@/engine';
import { Button, Card, CategoryIcon, Ionicons, PressableScale, Row, Screen, Segmented, T, haptic, shortAccount, useMoney, type IconName } from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

const splitMessages = (text: string) => text.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);

export default function Add() {
  const c = useTheme();
  const money = useMoney();
  const params = useLocalSearchParams<{ sms?: string; from?: string }>();
  const { addMessages, addManual, state } = useLedger();
  const [mode, setMode] = useState<'manual' | 'paste'>(params.sms ? 'paste' : 'manual');
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ added: Transaction[]; note?: string } | null>(null);
  const handled = useRef(false);

  // iPhone Shortcuts automation opens hisaab://add?sms=<message>&from=<sender>
  useEffect(() => {
    if (!params.sms || handled.current) return;
    handled.current = true;
    addMessages([{ body: String(params.sms), sender: params.from ? String(params.from) : undefined, receivedAt: Date.now() }], 'shortcut').then((added) => {
      haptic('success');
      setResult({ added, note: added.length ? undefined : 'That message wasn\'t a completed payment (or it was already saved).' });
    });
  }, [params.sms, params.from, addMessages]);

  const previews = useMemo(() => splitMessages(text).map((body) => {
    const r = parseSms({ body, receivedAt: Date.now() });
    return { body, r, category: r.ok ? categorize(r.data, state.rules) : undefined };
  }), [text, state.rules]);
  const valid = previews.filter((p) => p.r.ok).length;

  if (result) {
    return (
      <Screen padTop={false} bottomPad={40}>
        <Animated.View entering={ZoomIn.springify().damping(14)} style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
          <View style={{ width: 84, height: 84, borderRadius: 30, backgroundColor: result.added.length ? c.incomeSoft : c.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={result.added.length ? 'checkmark' : 'information'} size={44} color={result.added.length ? c.income : c.brand} />
          </View>
          <T v="h2" center>{result.added.length ? `${result.added.length} saved` : 'Nothing new'}</T>
          {result.note && <T v="sub" center>{result.note}</T>}
        </Animated.View>
        {result.added.slice(0, 8).map((t) => (
          <Card key={t.id}>
            <Row>
              <CategoryIcon id={t.category} />
              <View style={{ flex: 1 }}>
                <T v="bodyB">{t.merchant ?? 'Unknown'}</T>
                <T v="caption">{shortAccount(t)}</T>
              </View>
              <T v="h3" color={t.type === 'credit' ? c.income : c.text}>{t.type === 'credit' ? '+' : '−'}{money(t.amount)}</T>
            </Row>
          </Card>
        ))}
        <Button title="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </Screen>
    );
  }

  return (
    <Screen padTop={false} bottomPad={40}>
      <Segmented options={[{ id: 'manual', label: 'Cash / manual' }, { id: 'paste', label: 'Paste bank SMS' }]} value={mode} onChange={setMode} />
      {mode === 'paste' ? (
        <>
          <T v="sub">Paste one or more SMS. Leave a blank line between messages.</T>
          <TextInput value={text} onChangeText={setText} multiline placeholder="Sent Rs.349.00 From HDFC Bank A/C *7788 To SWIGGY On 03/12/26 Ref 633798765432" placeholderTextColor={c.faint} style={{ minHeight: 140, backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.md, padding: 14, color: c.text, fontSize: 14, fontFamily: font.medium, textAlignVertical: 'top' }} />
          <Button title="Paste from clipboard" kind="secondary" icon="clipboard-outline" onPress={async () => setText(await Clipboard.getStringAsync())} />
          {previews.map((p, i) => (
            <Card key={i}>
              {p.r.ok ? (
                <Row>
                  <CategoryIcon id={p.category!} size={38} />
                  <View style={{ flex: 1 }}>
                    <T v="bodyB" numberOfLines={1}>{p.r.data.merchant ?? '—'}</T>
                    <T v="caption">{p.r.data.bank}{p.r.data.accountLast4 ? ` ••${p.r.data.accountLast4}` : ''} · {p.r.data.channel}</T>
                  </View>
                  <T v="h3" color={p.r.data.type === 'credit' ? c.income : c.expense}>{p.r.data.type === 'credit' ? '+' : '−'}{money(p.r.data.amount, true).replace('−', '')}</T>
                </Row>
              ) : (
                <Row><Ionicons name="remove-circle-outline" size={18} color={c.warn} /><T v="small" color={c.warn} style={{ flex: 1 }}>Skipped ({p.r.reason.replace('_', ' ')}): “{p.body.slice(0, 50)}…”</T></Row>
              )}
            </Card>
          ))}
          <Button title={valid ? `Save ${valid} transaction${valid > 1 ? 's' : ''}` : 'Save'} disabled={!valid} onPress={async () => {
            const added = await addMessages(splitMessages(text).map((body) => ({ body, receivedAt: Date.now() })), 'paste');
            haptic('success');
            setResult({ added, note: added.length < valid ? 'Some were already tracked.' : undefined });
          }} />
        </>
      ) : (
        <ManualForm onSave={async (t) => { await addManual(t); haptic('success'); router.back(); }} />
      )}
    </Screen>
  );
}

function ManualForm({ onSave }: { onSave: (t: Parameters<ReturnType<typeof useLedger>['addManual']>[0]) => void }) {
  const c = useTheme();
  const [type, setType] = useState<TxnType>('debit');
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState<CategoryId>('food');
  const [picked, setPicked] = useState(false);
  const [kind, setKind] = useState<'cash' | 'bank'>('cash');
  const { state } = useLedger();
  // as you type "Swiggy" / "Apollo" / "Ramesh", the category follows — until you pick one yourself
  const onMerchant = (v: string) => {
    setMerchant(v);
    if (picked || v.trim().length < 3) return;
    const guess = categorize({ type, amount: 1, bank: 'Cash', bankCode: 'CASH', accountKind: 'cash', channel: 'Cash', date: Date.now(), raw: v, merchant: v.trim() }, state.rules);
    if (guess !== 'other_expense' && guess !== 'other_income') setCategory(guess);
  };
  const cats = type === 'debit' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const n = parseFloat(amount.replace(/,/g, ''));
  const input = { backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.md, padding: 15, color: c.text, fontSize: 16, fontFamily: font.medium };

  return (
    <>
      <Segmented options={[{ id: 'debit', label: 'Money out' }, { id: 'credit', label: 'Money in' }]} value={type} onChange={(v) => { setType(v); setCategory(v === 'debit' ? 'food' : 'other_income'); }} />
      <View style={{ alignItems: 'center', paddingVertical: 8 }}>
        <Row gap={4}>
          <T v="display" color={c.faint}>₹</T>
          <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={c.faint} autoFocus style={{ fontSize: 46, fontFamily: font.heavy, color: type === 'credit' ? c.income : c.text, minWidth: 80, textAlign: 'center' }} />
        </Row>
      </View>
      <TextInput value={merchant} onChangeText={onMerchant} placeholder={type === 'debit' ? 'Paid to (e.g. Sabziwala)' : 'Received from'} placeholderTextColor={c.faint} style={input} />
      <Segmented options={[{ id: 'cash', label: 'Cash' }, { id: 'bank', label: 'Other account' }]} value={kind} onChange={setKind} />
      <T v="label">CATEGORY</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {cats.map((cat) => {
          const on = category === cat.id;
          return (
            <PressableScale key={cat.id} onPress={() => { haptic('select'); setPicked(true); setCategory(cat.id); }} haptics={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? cat.color : c.stroke, backgroundColor: on ? cat.color + '26' : c.card }}>
              <Ionicons name={cat.icon as IconName} size={14} color={cat.color} />
              <T v="small" color={c.text} style={{ fontFamily: font.semibold }}>{cat.label}</T>
            </PressableScale>
          );
        })}
      </View>
      <Button title="Save" icon="checkmark" disabled={!(n > 0)} onPress={() => onSave({ type, amount: Math.round(n * 100) / 100, merchant: merchant.trim() || undefined, category, accountKind: kind, date: Date.now(), source: 'manual' })} />
    </>
  );
}
