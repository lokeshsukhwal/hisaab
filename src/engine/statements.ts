// Imports bank / card statements exported as CSV (every Indian net-banking site offers
// "Download as CSV/Excel"). Columns are detected automatically.

import { nameFromVpa } from './parser';
import type { ParsedSms } from './types';

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',' || ch === '\t' || ch === ';') { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some((c) => c)) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c)) rows.push(row);
  return rows;
}

const MON: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

export function parseDate(s: string): number | undefined {
  s = s.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12).getTime();
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return new Date(y, +m[2] - 1, +m[1], 12).getTime(); }
  m = s.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s-,]+(\d{2,4})/);
  if (m && MON[m[2].toLowerCase()] !== undefined) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return new Date(y, MON[m[2].toLowerCase()], +m[1], 12).getTime(); }
  return undefined;
}

const num = (s?: string) => {
  if (!s) return 0;
  const n = parseFloat(s.replace(/[₹,\s]|INR|Rs\.?/gi, '').replace(/(Cr|Dr)$/i, ''));
  return Number.isFinite(n) ? Math.abs(n) : 0;
};

/** Pull a readable payee out of a narration like "UPI/633712/SWIGGY/swiggy@axis/..." */
export function payeeFromNarration(n: string): { merchant?: string; vpa?: string; ref?: string } {
  const vpa = n.match(/[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}/)?.[0];
  const ref = n.match(/\b(\d{12})\b/)?.[1];
  const parts = n.split(/[/\-]/).map((p) => p.trim()).filter(Boolean);
  const junk = /^(UPI|IMPS|NEFT|RTGS|DR|CR|P2A|P2M|TO|FROM|TRANSFER|TRF|PAYMENT|PAY|BY|MB|IB|POS|ATM|ECOM|INB|ACH|NACH|SI|BIL|ONL|REF|NA|\d+|[A-Z]{4}0[A-Z0-9]{6}|.*@.*|PAYMENT FROM PHONE|SENT USING PAYTM UPI|UPI INTENT|COLLECT)$/i;
  const name = parts.find((p) => !junk.test(p) && /[A-Za-z]{3}/.test(p));
  let merchant = name?.replace(/\s{2,}/g, ' ');
  if (merchant && merchant === merchant.toUpperCase()) merchant = merchant.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase());
  if (!merchant && vpa) merchant = nameFromVpa(vpa);
  return { merchant: merchant?.slice(0, 40), vpa, ref };
}

export interface StatementResult { rows: ParsedSms[]; skipped: number; detected: string }

export function parseStatement(text: string, bankName = 'Imported', last4?: string): StatementResult {
  const all = parseCsv(text);
  // find the header row (first row mentioning a date and an amount-like column)
  const hi = all.findIndex((r) => r.some((c) => /date/i.test(c)) && r.some((c) => /(debit|withdraw|credit|deposit|amount)/i.test(c)));
  if (hi === -1) return { rows: [], skipped: all.length, detected: 'No header row with Date and Amount columns found' };
  const h = all[hi].map((c) => c.toLowerCase());
  const col = (re: RegExp) => h.findIndex((c) => re.test(c));
  const iDate = col(/^(txn |transaction |value )?date|date$/);
  const iDesc = col(/(narration|description|particular|remark|details|transaction details)/);
  const iDr = col(/(debit|withdraw|dr\b)/);
  const iCr = col(/(credit|deposit|cr\b)/);
  const iAmt = col(/^amount|amount \(|txn amount|transaction amount/);
  const iType = col(/^(type|dr\s*\/\s*cr|cr\/dr|debit\/credit)$/);
  const iBal = col(/balance/);
  const iRef = col(/(ref|cheque|chq)/);

  const rows: ParsedSms[] = [];
  let skipped = 0;
  for (const r of all.slice(hi + 1)) {
    const date = iDate >= 0 ? parseDate(r[iDate] ?? '') : undefined;
    if (!date) { skipped++; continue; }
    let type: 'debit' | 'credit' | undefined;
    let amount = 0;
    if (iDr >= 0 && num(r[iDr]) > 0) { type = 'debit'; amount = num(r[iDr]); }
    else if (iCr >= 0 && num(r[iCr]) > 0) { type = 'credit'; amount = num(r[iCr]); }
    else if (iAmt >= 0 && num(r[iAmt]) > 0) {
      amount = num(r[iAmt]);
      const t = (iType >= 0 ? r[iType] : r[iAmt]) ?? '';
      type = /cr|credit|deposit/i.test(t) ? 'credit' : /^-/.test(r[iAmt] ?? '') || /dr|debit|withdraw/i.test(t) ? 'debit' : 'debit';
    }
    if (!type || !amount) { skipped++; continue; }
    const desc = iDesc >= 0 ? r[iDesc] ?? '' : '';
    const p = payeeFromNarration(desc);
    rows.push({
      type,
      amount,
      bank: bankName,
      bankCode: bankName.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10) || 'IMPORT',
      accountLast4: last4,
      accountKind: 'bank',
      merchant: p.merchant,
      vpa: p.vpa,
      channel: /UPI/i.test(desc) ? 'UPI' : /NEFT/i.test(desc) ? 'NEFT' : /IMPS/i.test(desc) ? 'IMPS' : /ATM|CASH WDL/i.test(desc) ? 'ATM' : /POS|CARD/i.test(desc) ? 'Card' : 'Other',
      refNo: (iRef >= 0 && r[iRef] && /\d{6,}/.test(r[iRef]) ? r[iRef] : undefined) ?? p.ref,
      date,
      balance: iBal >= 0 && r[iBal] ? num(r[iBal]) : undefined,
      raw: desc,
    });
  }
  return { rows, skipped, detected: `Columns: ${[iDate, iDesc, iDr, iCr, iAmt, iBal].filter((i) => i >= 0).map((i) => all[hi][i]).join(', ')}` };
}
