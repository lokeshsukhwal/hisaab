import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { useLedger } from '@/data/LedgerContext';
import { CATEGORIES, categorize, categoryMeta, merchantKey, type CategoryId } from '@/engine';
import { Button, Card, CategoryIcon, Divider, Ionicons, PressableScale, Reveal, Row, Screen, T, Toggle, haptic, shortAccount, useMoney, type IconName } from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

export default function TxnDetail() {
  const c = useTheme();
  const money = useMoney();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, setCategory, updateTxn, deleteTxn } = useLedger();
  const t = state.transactions.find((x) => x.id === id);
  const [similar, setSimilar] = useState(true);
  const [picking, setPicking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [note, setNote] = useState(t?.note ?? '');
  const [editing, setEditing] = useState(false);
  const [eName, setEName] = useState(t?.merchant ?? '');
  const [eAmt, setEAmt] = useState(t ? String(t.amount) : '');

  if (!t) return <Screen padTop={false}><T v="sub">This transaction no longer exists.</T></Screen>;
  const m = categoryMeta(t.category);
  const sameMerchant = state.transactions.filter((x) => x.id !== t.id && merchantKey(x) === merchantKey(t) && x.type === t.type).length;
  const options = CATEGORIES.filter((cat) => (t.type === 'debit' ? cat.kind !== 'income' : cat.kind !== 'expense'));
  const rows: [string, string | undefined][] = [
    ['Date', new Date(t.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })],
    ['Account', shortAccount(t)],
    ['Paid via', t.viaApp ? `${t.viaApp} · ${t.channel}` : t.channel],
    ['UPI ID', t.vpa],
    ['Reference', t.refNo],
    ['Balance after', t.balance !== undefined ? money(t.balance, true) : undefined],
    ['Tracked from', { sms: 'Bank SMS', shortcut: 'iPhone Shortcut', paste: 'Pasted SMS', manual: 'Added by you', notification: 'UPI app alert', statement: 'Bank statement' }[t.source]],
  ];
  const srcIcon: IconName = t.source === 'notification' ? 'notifications' : t.source === 'statement' ? 'document-text' : t.source === 'manual' ? 'create' : 'chatbubble-ellipses';

  return (
    <Screen padTop={false}>
      <Reveal i={0}>
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 10 }}>
          <CategoryIcon id={t.category} size={68} />
          <T v="display" color={t.type === 'credit' ? c.income : c.text}>{t.type === 'credit' ? '+' : '−'}{money(t.amount, true).replace('−', '')}</T>
          <T v="h3" center>{t.merchant ?? m.label}</T>
          <Row gap={6}>
            <Ionicons name={srcIcon} size={13} color={c.sub} />
            <T v="caption">Tracked automatically</T>
          </Row>
          {t.isSelfTransfer && <T v="small" center>Moved between your own accounts — not counted as spending or income.</T>}
        </View>
      </Reveal>

      <Reveal i={1}>
        {editing ? (
          <Card style={{ gap: 12, borderColor: c.brand + '55' }}>
            <T v="bodyB">Edit transaction</T>
            <TextInput value={eName} onChangeText={setEName} placeholder="Shop or person" placeholderTextColor={c.faint} style={{ backgroundColor: c.cardHi, borderRadius: radius.sm, padding: 13, color: c.text, fontSize: 15, fontFamily: font.semibold }} />
            <TextInput value={eAmt} onChangeText={setEAmt} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={c.faint} style={{ backgroundColor: c.cardHi, borderRadius: radius.sm, padding: 13, color: c.text, fontSize: 15, fontFamily: font.semibold }} />
            <T v="caption">Change the name and the category updates itself — and Hisaab remembers it for next time.</T>
            <Row gap={8}>
              <Button title="Save" style={{ flex: 1 }} onPress={() => {
                const amount = parseFloat(eAmt.replace(/,/g, ''));
                const merchant = eName.trim() || undefined;
                const patch: Partial<typeof t> = { merchant, amount: amount > 0 ? Math.round(amount * 100) / 100 : t.amount };
                if (merchant !== t.merchant) {
                  const guess = categorize({ ...t, ...patch, vpa: undefined }, state.rules);
                  if (guess !== 'other_expense' && guess !== 'other_income') patch.category = guess;
                }
                updateTxn(t.id, patch);
                if (patch.category && merchant) setCategory(t.id, patch.category, false);
                haptic('success');
                setEditing(false);
              }} />
              <Button title="Cancel" kind="ghost" onPress={() => setEditing(false)} />
            </Row>
          </Card>
        ) : (
          <PressableScale onPress={() => { setEName(t.merchant ?? ''); setEAmt(String(t.amount)); setEditing(true); }} style={{ alignSelf: 'center', flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: c.brandSoft }}>
            <Ionicons name="create-outline" size={15} color={c.brand} />
            <T v="small" color={c.brand} style={{ fontFamily: font.bold }}>Edit name or amount</T>
          </PressableScale>
        )}
      </Reveal>

      <Reveal i={2}>
        <Card onPress={() => setPicking((p) => !p)}>
          <Row>
            <T v="sub" style={{ flex: 1 }}>Category</T>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: m.color }} />
            <T v="bodyB">{m.label}</T>
            <Ionicons name={picking ? 'chevron-up' : 'chevron-down'} size={18} color={c.sub} />
          </Row>
        </Card>
      </Reveal>
      {picking && (
        <Animated.View entering={FadeIn}>
          <Card style={{ gap: 14 }}>
            {sameMerchant > 0 && (
              <Row>
                <T v="small" style={{ flex: 1 }}>Apply to {sameMerchant} other payment{sameMerchant > 1 ? 's' : ''} to {t.merchant} and remember</T>
                <Toggle value={similar} onChange={setSimilar} />
              </Row>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {options.map((cat) => {
                const on = t.category === cat.id;
                return (
                  <PressableScale key={cat.id} onPress={() => { setCategory(t.id, cat.id as CategoryId, similar); haptic('success'); setPicking(false); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 11, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? cat.color : c.stroke, backgroundColor: on ? cat.color + '26' : c.cardHi }}>
                    <Ionicons name={cat.icon as IconName} size={14} color={cat.color} />
                    <T v="small" color={c.text} style={{ fontFamily: font.semibold }}>{cat.label}</T>
                  </PressableScale>
                );
              })}
            </View>
          </Card>
        </Animated.View>
      )}

      <Reveal i={2}>
        <Card style={{ paddingVertical: 4 }}>
          {rows.filter(([, v]) => v).map(([k, v], i) => (
            <View key={k}>
              {i > 0 && <Divider inset={0} />}
              <Row style={{ paddingVertical: 12 }}>
                <T v="sub" style={{ width: 110 }}>{k}</T>
                <T v="bodyB" style={{ flex: 1, textAlign: 'right' }}>{v}</T>
              </Row>
            </View>
          ))}
        </Card>
      </Reveal>

      <Reveal i={3}>
        <TextInput value={note} onChangeText={setNote} onBlur={() => note !== (t.note ?? '') && updateTxn(t.id, { note })} placeholder="Add a note — e.g. Mom's birthday gift" placeholderTextColor={c.faint} style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.md, padding: 15, color: c.text, fontSize: 15, fontFamily: font.medium }} />
      </Reveal>

      {!!t.raw && (
        <Reveal i={4}>
          <Card style={{ gap: 6 }}>
            <T v="label">ORIGINAL MESSAGE{t.sender ? ` · ${t.sender}` : ''}</T>
            <T v="small" style={{ fontFamily: 'monospace' }}>{t.raw}</T>
          </Card>
        </Reveal>
      )}

      <Button kind="danger" icon="trash-outline" title={confirmDelete ? 'Tap again to delete' : 'Delete transaction'} onPress={() => {
        if (!confirmDelete) { setConfirmDelete(true); return; }
        deleteTxn(t.id);
        router.back();
      }} />
    </Screen>
  );
}
