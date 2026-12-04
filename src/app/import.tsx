import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';

import { useLedger } from '@/data/LedgerContext';
import { readPickedText } from '@/data/readFile';
import { BANKS, categorize, parseStatement } from '@/engine';
import { Button, Card, CategoryIcon, Chip, ChipRow, Divider, Ionicons, Row, Screen, T, fmtDate, haptic, useMoney } from '@/ui/kit';
import { font, radius, useTheme } from '@/ui/theme';

const BANK_CHOICES = ['HDFC', 'ICICI', 'SBI', 'AXIS', 'KOTAK', 'PNB', 'BOB', 'IDFC', 'YES', 'CANARA'];

export default function ImportStatement() {
  const c = useTheme();
  const money = useMoney();
  const { addStatement, state } = useLedger();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [bank, setBank] = useState('HDFC');
  const [last4, setLast4] = useState('');
  const [result, setResult] = useState('');
  const [err, setErr] = useState('');

  const bankName = BANKS.find((b) => b.code === bank)?.name ?? bank;
  const parsed = useMemo(() => (text ? parseStatement(text, bankName, last4 || undefined) : null), [text, bankName, last4]);
  const rows = parsed?.rows.map((r) => ({ ...r, bankCode: bank })) ?? [];

  const pick = async () => {
    setErr('');
    const r = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/csv', 'text/tab-separated-values', '*/*'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    if (/\.(xlsx?|pdf)$/i.test(a.name)) { setErr('Please download the statement as CSV (most net-banking sites offer it next to Excel/PDF).'); return; }
    try {
      setText(await readPickedText(a));
      setFileName(a.name);
    } catch (e) {
      setErr(`Couldn't read the file: ${String(e)}`);
    }
  };

  if (result) {
    return (
      <Screen padTop={false}>
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 32 }}>
          <Ionicons name="checkmark-circle" size={56} color={c.income} />
          <T v="h2" center>{result}</T>
          <T v="sub" center>Duplicates of payments already tracked from SMS were merged automatically.</T>
        </Card>
        <Button title="Done" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen padTop={false}>
      <T v="sub">Download your statement as <T v="sub" color={c.text} style={{ fontFamily: font.bold }}>CSV</T> from net banking (Accounts → Statement → Download), then pick it here. Hisaab detects the columns, names every payee and skips anything already tracked.</T>

      <T v="label">WHICH ACCOUNT?</T>
      <ChipRow>{BANK_CHOICES.map((b) => <Chip key={b} label={b} active={bank === b} onPress={() => setBank(b)} />)}</ChipRow>
      <TextInput value={last4} onChangeText={(v) => setLast4(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="Last 4 digits of the account (optional)" placeholderTextColor={c.faint} style={{ backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.md, padding: 14, color: c.text, fontSize: 15, fontFamily: font.medium }} />

      <Button title={fileName ? `Picked: ${fileName}` : 'Choose CSV file'} icon="folder-open" kind={fileName ? 'secondary' : 'primary'} onPress={pick} />
      <T v="caption" center>or paste the CSV text</T>
      <TextInput value={text} onChangeText={setText} multiline placeholder="Date,Narration,Withdrawal,Deposit,Balance…" placeholderTextColor={c.faint} style={{ minHeight: 90, maxHeight: 180, backgroundColor: c.card, borderWidth: 1, borderColor: c.stroke, borderRadius: radius.md, padding: 12, color: c.text, fontSize: 12, fontFamily: font.medium, textAlignVertical: 'top' }} />
      {!!err && <T v="small" color={c.expense}>{err}</T>}

      {parsed && (
        <Card style={{ gap: 4 }}>
          <Row between>
            <T v="bodyB">{rows.length} transactions found</T>
            {parsed.skipped > 0 && <T v="caption">{parsed.skipped} lines skipped</T>}
          </Row>
          <T v="caption">{parsed.detected}</T>
          {rows.slice(0, 6).map((r, i) => (
            <View key={i}>
              <Divider inset={0} />
              <Row style={{ paddingVertical: 8 }}>
                <CategoryIcon id={categorize(r, state.rules)} size={32} />
                <View style={{ flex: 1 }}>
                  <T v="sub" color={c.text} numberOfLines={1} style={{ fontFamily: font.semibold }}>{r.merchant ?? r.raw.slice(0, 30)}</T>
                  <T v="caption">{fmtDate(r.date)} · {r.channel}</T>
                </View>
                <T v="sub" color={r.type === 'credit' ? c.income : c.text} style={{ fontFamily: font.bold }}>{r.type === 'credit' ? '+' : '−'}{money(r.amount)}</T>
              </Row>
            </View>
          ))}
        </Card>
      )}
      <Button
        title={rows.length ? `Import ${rows.length} transactions` : 'Import'}
        icon="cloud-download"
        disabled={!rows.length}
        onPress={async () => {
          const added = await addStatement(rows);
          haptic('success');
          setResult(`${added.length} new transaction${added.length === 1 ? '' : 's'} added`);
        }}
      />
    </Screen>
  );
}
