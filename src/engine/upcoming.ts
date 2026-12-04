// Bills and auto-debits that are COMING: credit-card dues and "will be debited" mandates.
// These SMS are ignored as transactions, but they tell us what money is about to leave.

import { detectBank } from './banks';

export interface Upcoming {
  id: string;
  kind: 'card_due' | 'autopay' | 'bill';
  name: string;
  amount: number;
  minDue?: number;
  dueDate: number;
  bank: string;
  last4?: string;
  raw: string;
}

const MON: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function dateAfter(text: string, re: RegExp): number | undefined {
  const m = text.match(re);
  if (!m) return undefined;
  const s = m[1];
  let d = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (d) { const y = +d[3] < 100 ? 2000 + +d[3] : +d[3]; return new Date(y, +d[2] - 1, +d[1], 9).getTime(); }
  d = s.match(/(\d{1,2})[-\s]?([A-Za-z]{3})[A-Za-z]*[-\s,]*(\d{2,4})/);
  if (d && MON[d[2].toLowerCase()] !== undefined) { const y = +d[3] < 100 ? 2000 + +d[3] : +d[3]; return new Date(y, MON[d[2].toLowerCase()], +d[1], 9).getTime(); }
  return undefined;
}

const amt = (s?: string) => (s ? parseFloat(s.replace(/,/g, '')) : NaN);

export function parseUpcoming(body: string, sender?: string, receivedAt = Date.now()): Upcoming | null {
  const text = body.replace(/\s+/g, ' ');
  const bank = detectBank(text, sender);
  const last4 = text.match(/(?:card|a\/c|account)[^0-9]{0,20}?[Xx*]*(\d{4})\b/i)?.[1];

  // Credit card statement: "Total due Rs 12,340.00, minimum due Rs 620.00. Payment due by 15-12-26"
  const total = text.match(/total (?:amount )?due[^0-9]{0,12}?([0-9][0-9,]*(?:\.\d{1,2})?)/i);
  if (total && /card/i.test(text)) {
    const due = dateAfter(text, /due (?:date|by|on)[:\s]*([0-9]{1,2}[-/.\s]?[A-Za-z0-9]{2,9}[-/.\s,]*[0-9]{2,4})/i);
    if (!due) return null;
    const min = text.match(/min(?:imum)? (?:amount )?due[^0-9]{0,12}?([0-9][0-9,]*(?:\.\d{1,2})?)/i);
    return { id: `cc-${bank.code}-${last4 ?? ''}-${due}`, kind: 'card_due', name: `${bank.name} credit card`, amount: amt(total[1]), minDue: min ? amt(min[1]) : undefined, dueDate: due, bank: bank.name, last4, raw: body };
  }

  // Mandate / autopay: "Rs 649.00 will be debited from your A/c XX2211 on 01-01-27 towards NETFLIX"
  if (/will be (debited|deducted|charged)/i.test(text)) {
    const a = text.match(/(?:Rs\.?|INR|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i);
    const due = dateAfter(text, /\bon\s+([0-9]{1,2}[-/.\s]?[A-Za-z0-9]{2,9}[-/.\s,]*[0-9]{2,4})/i);
    if (!a || !due || due < receivedAt - 86400e3) return null;
    const who = text.match(/towards\s+(.+?)(?:\s+mandate|\s+(?:on|for|via|UMRN)\b|[.]|$)/i)?.[1] ?? text.match(/\bfor\s+([A-Za-z][A-Za-z0-9 &]{2,30})/)?.[1] ?? 'Auto-debit';
    const name = who.trim().toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase());
    return { id: `ap-${name}-${amt(a[1])}-${due}`, kind: 'autopay', name, amount: amt(a[1]), dueDate: due, bank: bank.name, last4, raw: body };
  }
  return null;
}
