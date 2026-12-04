import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { SectionList, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLedger } from '@/data/LedgerContext';
import { accountKeyOf, accountsSummary, categoryMeta, isExpense, isIncome, periodWindow, type CategoryId, type Period, type Transaction } from '@/engine';
import { Chip, ChipRow, Divider, Glow, Ionicons, Row, T, TxnRow, shortAccount, useMoney } from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

type Flow = 'all' | 'out' | 'in';
const RANGES: { id: 'all' | Period; label: string }[] = [
  { id: 'all', label: 'All time' }, { id: 'day', label: 'Today' }, { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' }, { id: 'quarter', label: 'This quarter' }, { id: 'year', label: 'This year' },
];

export default function Activity() {
  const c = useTheme();
  const money = useMoney();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ category?: string; account?: string }>();
  const { state } = useLedger();
  const [q, setQ] = useState('');
  const [flow, setFlow] = useState<Flow>('all');
  const [range, setRange] = useState<'all' | Period>('all');
  const [category, setCategory] = useState<string | undefined>(params.category);
  const [account, setAccount] = useState<string | undefined>(params.account);
  useEffect(() => { setCategory(params.category); }, [params.category]);
  useEffect(() => { setAccount(params.account); }, [params.account]);

  const accounts = useMemo(() => accountsSummary(state.transactions), [state.transactions]);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const w = range === 'all' ? null : periodWindow(range, Date.now(), 0);
    return state.transactions.filter((t) => {
      if (w && (t.date < w.from || t.date > w.to)) return false;
      if (flow === 'out' && t.type !== 'debit') return false;
      if (flow === 'in' && t.type !== 'credit') return false;
      if (category && t.category !== category) return false;
      if (account && accountKeyOf(t) !== account) return false;
      if (needle) {
        const hay = `${t.merchant ?? ''} ${t.vpa ?? ''} ${categoryMeta(t.category).label} ${t.bank} ${t.note ?? ''} ${t.amount} ${t.viaApp ?? ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [state.transactions, q, flow, range, category, account]);

  const sections = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    const today = new Date().toDateString();
    const yday = new Date(Date.now() - 86400e3).toDateString();
    for (const t of filtered) {
      const d = new Date(t.date);
      const k = d.toDateString() === today ? 'Today' : d.toDateString() === yday ? 'Yesterday' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
      map.set(k, [...(map.get(k) ?? []), t]);
    }
    return [...map.entries()].map(([title, data]) => ({ title, data, out: data.filter(isExpense).reduce((a, t) => a + t.amount, 0) }));
  }, [filtered]);

  const totalOut = filtered.filter(isExpense).reduce((a, t) => a + t.amount, 0);
  const totalIn = filtered.filter(isIncome).reduce((a, t) => a + t.amount, 0);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Glow />
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 20, gap: 12, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <T v="h1">Activity</T>
        <Row style={{ backgroundColor: c.card, borderRadius: radius.md, paddingHorizontal: 14, borderWidth: 1, borderColor: c.stroke }}>
          <Ionicons name="search" size={18} color={c.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search shops, people, amounts…" placeholderTextColor={c.faint} style={{ flex: 1, paddingVertical: 13, color: c.text, fontSize: 15, fontFamily: font.medium }} />
          {!!q && <Ionicons name="close-circle" size={18} color={c.faint} onPress={() => setQ('')} />}
        </Row>
        <ChipRow>
          {RANGES.map((r) => <Chip key={r.id} label={r.label} active={range === r.id} onPress={() => setRange(r.id)} />)}
        </ChipRow>
        <ChipRow>
          <Chip label="In & out" active={flow === 'all'} onPress={() => setFlow('all')} />
          <Chip label="Spent" icon="arrow-up" active={flow === 'out'} onPress={() => setFlow('out')} color={c.expense} />
          <Chip label="Received" icon="arrow-down" active={flow === 'in'} onPress={() => setFlow('in')} color={c.income} />
          {category && <Chip label={`${categoryMeta(category as CategoryId).label}  ✕`} active onPress={() => setCategory(undefined)} color={categoryMeta(category as CategoryId).color} />}
          {accounts.map((a) => <Chip key={a.key} label={shortAccount({ bank: a.bank, accountLast4: a.last4, accountKind: a.kind })} active={account === a.key} onPress={() => setAccount(account === a.key ? undefined : a.key)} />)}
        </ChipRow>
        <Row between>
          <T v="small">{filtered.length} transactions</T>
          <T v="small">
            <T v="small" color={c.expense} style={{ fontFamily: font.bold }}>−{money(totalOut).replace('−', '')}</T>
            {'   '}
            <T v="small" color={c.income} style={{ fontFamily: font.bold }}>+{money(totalIn)}</T>
          </T>
        </Row>
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(t) => t.id}
        stickySectionHeadersEnabled={false}
        initialNumToRender={20}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 130, maxWidth: 760, width: '100%', alignSelf: 'center' }}
        renderSectionHeader={({ section }) => (
          <Row between style={{ marginTop: 18, marginBottom: 6 }}>
            <T v="label">{section.title.toUpperCase()}</T>
            {section.out > 0 && <T v="caption">{money(section.out)} spent</T>}
          </Row>
        )}
        renderItem={({ item, index, section }) => (
          <View style={{ backgroundColor: c.card, paddingHorizontal: 14, borderLeftWidth: 1, borderRightWidth: 1, borderColor: c.stroke, borderTopWidth: index === 0 ? 1 : 0, borderBottomWidth: index === section.data.length - 1 ? 1 : 0, borderTopLeftRadius: index === 0 ? radius.lg : 0, borderTopRightRadius: index === 0 ? radius.lg : 0, borderBottomLeftRadius: index === section.data.length - 1 ? radius.lg : 0, borderBottomRightRadius: index === section.data.length - 1 ? radius.lg : 0 }}>
            {index > 0 && <Divider />}
            <TxnRow t={item} onPress={() => router.push({ pathname: '/txn/[id]', params: { id: item.id } })} />
          </View>
        )}
        ListEmptyComponent={<T v="sub" center style={{ marginTop: 50 }}>No matching transactions.</T>}
      />
    </View>
  );
}
