import { categoryMeta, type Transaction } from '@/engine';

const esc = (v: unknown) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(txns: Transaction[]): string {
  const head = ['Date', 'Time', 'Type', 'Amount', 'Category', 'Merchant / Person', 'UPI ID', 'Bank', 'Account', 'Account type', 'Mode', 'Reference', 'Balance after', 'Note'];
  const rows = txns.map((t) => {
    const d = new Date(t.date);
    return [
      d.toLocaleDateString('en-CA'),
      d.toTimeString().slice(0, 5),
      t.type === 'credit' ? 'Credit' : 'Debit',
      t.amount.toFixed(2),
      categoryMeta(t.category).label,
      t.merchant,
      t.vpa,
      t.bank,
      t.accountLast4 ? `XX${t.accountLast4}` : '',
      t.accountKind,
      t.channel,
      t.refNo,
      t.balance,
      t.note,
    ].map(esc).join(',');
  });
  return [head.join(','), ...rows].join('\n');
}
