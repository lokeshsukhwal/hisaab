import { useMemo } from 'react';
import { View } from 'react-native';

import { useLedger } from '@/data/LedgerContext';
import { accountsSummary, inRange, monthBounds } from '@/engine';
import { AccountCard } from '@/ui/AccountCard';
import { Card, Empty, Reveal, Row, Screen, T, useMoney } from '@/ui/kit';
import { useTheme } from '@/ui/theme';

export default function Accounts() {
  const c = useTheme();
  const money = useMoney();
  const { state } = useLedger();
  const all = useMemo(() => accountsSummary(state.transactions), [state.transactions]);
  const month = useMemo(() => { const b = monthBounds(Date.now()); return new Map(accountsSummary(inRange(state.transactions, b.from, b.to)).map((a) => [a.key, a])); }, [state.transactions]);
  const banks = all.filter((a) => a.kind === 'bank');
  const total = banks.reduce((s, a) => s + (a.balance ?? 0), 0);
  const groups: [string, typeof all][] = [
    ['Bank accounts', banks],
    ['Credit cards', all.filter((a) => a.kind === 'credit_card')],
    ['Wallets & UPI apps', all.filter((a) => a.kind === 'wallet' || a.kind === 'app')],
    ['Cash & manual', all.filter((a) => a.kind === 'cash')],
  ];

  if (!all.length) return <Screen padTop={false}><Empty icon="wallet-outline" title="No accounts yet" body="Every bank account, card and wallet shows up here automatically, kept separate." /></Screen>;

  return (
    <Screen padTop={false}>
      <Reveal i={0}>
        <Card style={{ gap: 4 }}>
          <T v="small">Bank balance (latest SMS)</T>
          <T v="h1">{money(total)}</T>
          <T v="caption">{all.length} accounts detected automatically</T>
        </Card>
      </Reveal>
      {groups.filter(([, list]) => list.length).map(([title, list], gi) => (
        <Reveal key={title} i={gi + 1} style={{ gap: 12 }}>
          <T v="h3">{title}</T>
          <Row gap={12} style={{ flexWrap: 'wrap' }}>
            {list.map((a) => <View key={a.key} style={{ flexGrow: 1, minWidth: 260 }}><AccountCard a={a} month={month.get(a.key)} full /></View>)}
          </Row>
        </Reveal>
      ))}
      <T v="caption" center color={c.faint}>Balances appear when your bank includes them in an SMS.</T>
    </Screen>
  );
}
