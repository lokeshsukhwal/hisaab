// Turns one bank / card / wallet SMS into a structured transaction.
// Works on the formats used by the big Indian banks (HDFC, ICICI, SBI, Axis, Kotak,
// PNB, BoB, Canara ...) plus generic wording, so unknown banks still mostly parse.

import { detectBank } from './banks';
import type { AccountKind, Channel, ParseResult, SmsInput, TxnType } from './types';

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};

// ---------- filters: things that look like money but are NOT a completed transaction ----------
const OTP_RE = /\b(OTP|one[\s-]?time[\s-]?password|verification code|secret code|CVV)\b/i;
const FAILED_RE = /\b(failed|declined|unsuccessful|could not be processed|was not successful|rejected)\b/i;
const FUTURE_RE =
  /\b(will be (debited|deducted|charged)|is due|due (on|by|date)|payment due|min(imum)? (amount )?due|total (amount )?due|has requested|requested money|collect request|request of|mandate (is )?(created|registered|set ?up)|scheduled|upcoming|statement (is )?(generated|ready)|bill (is )?generated|to be debited)\b/i;
const PROMO_RE =
  /\b(offer|pre[\s-]?approved|get up ?to|loan of up ?to|apply now|click here|limited period|win |congratulations|eligible for|upgrade now|hurry|lowest rate)\b/i;

const DEBIT_RE =
  /\b(debited|debit of|debit|spent|paid|sent|withdrawn|withdrawal|purchase[ds]?|deducted|charged|transferred from|txn of|used for|payment of|auto ?pay(ment)?)\b/gi;
const CREDIT_RE =
  /\b(credited|credit of|received|deposited|refund(ed)?|reversed|reversal|cashback|added to (your )?(wallet|a\/c|account)|transferred to your)\b/gi;

const CURRENCY_AMT_RE = /(?:Rs\.?|INR|₹|Rupees)\s*:?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;
const BARE_AMT_RE =
  /\b(?:debited|credited|sent|paid|spent|received|withdrawn)\s+(?:by|for|with|of|amount)?\s*(?:Rs\.?|INR|₹)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;
const NOT_TXN_AMT_BEFORE = /(bal(ance)?|avl\.?|available|limit|lmt|due|outstanding|o\/s)[\s:.-]*(is|of)?[\s:.-]*$/i;

const VPA_RE = /([a-zA-Z0-9][a-zA-Z0-9.\-_]{1,60})@([a-zA-Z][a-zA-Z0-9]{1,20})\b/;

function toNumber(s: string): number {
  return parseFloat(s.replace(/,/g, ''));
}

function findAmount(text: string): number | undefined {
  CURRENCY_AMT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = CURRENCY_AMT_RE.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 22), m.index);
    if (NOT_TXN_AMT_BEFORE.test(before)) continue; // that's a balance / limit, not the txn
    const n = toNumber(m[1]);
    if (n > 0) return n;
  }
  const bare = text.match(BARE_AMT_RE);
  if (bare) {
    const n = toNumber(bare[1]);
    if (n > 0) return n;
  }
  return undefined;
}

function firstIndex(re: RegExp, text: string): number {
  re.lastIndex = 0;
  const m = re.exec(text);
  return m ? m.index : -1;
}

function detectType(text: string): TxnType | undefined {
  // Credit-card bill acknowledgements: "Payment of Rs X received towards your credit card"
  if (/payment\s+(of\s+)?.{0,30}(received|credited).{0,40}(credit\s*card|card)/i.test(text)) return 'credit';
  const d = firstIndex(DEBIT_RE, text);
  const c = firstIndex(CREDIT_RE, text);
  if (d === -1 && c === -1) return undefined;
  if (d === -1) return 'credit';
  if (c === -1) return 'debit';
  return d < c ? 'debit' : 'credit'; // the first verb describes the user's own account
}

function detectAccount(text: string): string | undefined {
  const patterns = [
    /(?:A\/c|Acct|Account|\bAC\b|a\/c\s*no\.?)\s*(?:no\.?|number)?\s*(?:ending\s*(?:with|in)?)?\s*[:\s-]*[Xx*.]*\s*(\d{3,6})\b/i,
    /(?:card|cc)\s*(?:no\.?)?\s*(?:ending\s*(?:with|in)?)?\s*[:\s-]*[Xx*.]*\s*(\d{4})\b/i,
    /ending\s*(?:with|in)?\s*[:\s]*[Xx*]*(\d{4})\b/i,
    /\b[Xx*]{2,}(\d{3,6})\b/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1].slice(-4);
  }
  return undefined;
}

function detectAccountKind(text: string, bankKind?: 'bank' | 'wallet'): AccountKind {
  if (bankKind === 'wallet' || /\bwallet\b/i.test(text)) return 'wallet';
  // "Acct XX903 debited ...; HDFC CREDIT CARD BILL credited" is a bank account paying a card bill
  const acctIdx = text.search(/\b(A\/c|Acct|Account|AC\s*X)/i);
  const cardIdx = text.search(/\bcard\b|\bCC\b/i);
  if (acctIdx !== -1 && (cardIdx === -1 || acctIdx < cardIdx)) return 'bank';
  if (/credit\s*card|\bCC\b/i.test(text)) return 'credit_card';
  if (/\bcard\b/i.test(text) && !/debit\s*card|ATM/i.test(text) && /spent|purchase|used|txn/i.test(text)) return 'credit_card';
  return 'bank';
}

function detectChannel(text: string): Channel {
  if (/\b(auto ?pay|e-?mandate|NACH|ECS|standing instruction|\bSI\b)/i.test(text)) return 'AutoPay';
  if (/\bATM\b|cash withdrawal|withdrawn at/i.test(text)) return 'ATM';
  if (/\bUPI\b|\bVPA\b/i.test(text) || VPA_RE.test(text)) return 'UPI';
  if (/\bIMPS\b/i.test(text)) return 'IMPS';
  if (/\bNEFT\b/i.test(text)) return 'NEFT';
  if (/\bRTGS\b/i.test(text)) return 'RTGS';
  if (/\bcard\b|\bPOS\b/i.test(text)) return 'Card';
  if (/\bwallet\b/i.test(text)) return 'Wallet';
  return 'Other';
}

function detectRef(text: string): string | undefined {
  const m =
    text.match(/UPI\/(?:P2[MA]|CR|DR)\/(\d{6,})/i) ||
    text.match(/(?:UPI\s*Ref(?:erence)?\s*(?:No\.?|#)?|Ref\.?\s*(?:No\.?|#|Number)?|RRN|Txn\s*(?:ID|No\.?)|Transaction\s*ID|UPI[:\s])\s*[:.\-]?\s*([A-Za-z0-9]{6,})/i);
  return m ? m[1] : undefined;
}

function detectBalance(text: string): number | undefined {
  const m = text.match(
    /(?:Avl\.?\s*Bal(?:ance)?|Available\s*Bal(?:ance)?|A\/c\s*Bal(?:ance)?|Clear\s*Bal|\bBal(?:ance)?)\s*(?:is|:|-)?\s*(?:Rs\.?|INR|₹)?\s*:?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
  );
  return m ? toNumber(m[1]) : undefined;
}

function detectAvailableLimit(text: string): number | undefined {
  const m = text.match(/(?:avl\.?|available|aval)\s*(?:credit\s*)?(?:limit|lmt)\s*(?:is|:|-)?\s*(?:Rs\.?|INR|₹)?\s*:?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  return m ? toNumber(m[1]) : undefined;
}

// ---------- merchant / counter-party ----------
const STOP_AFTER = String.raw`(?=\s+(?:(?:on|ref|via|using|for|from|upi|avl|bal|info|txn|has|have|is|was|been|credited|debited|not|if|dated)\b|at\s+\d|\d{1,2}[-/])|[.;(]|\s*$)`;

function cleanName(s: string): string {
  let out = s
    .replace(/\b(VPA|UPI|A\/c linked to|linked to|a\/c|account)\b/gi, ' ')
    .replace(/[_*]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:,-]+|[\s:,.-]+$/g, '')
    .trim();
  if (out.length > 40) out = out.slice(0, 40).trim();
  // Title-case SHOUTING NAMES
  if (out === out.toUpperCase() && /[A-Z]{3}/.test(out)) {
    out = out.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase());
  }
  return out;
}

/** Turn a UPI id into something readable: "swiggy.upi@axisbank" -> "Swiggy" */
export function nameFromVpa(vpa: string): string {
  const local = vpa.split('@')[0].toLowerCase();
  if (/^(paytmqr|q\d|bharatpe|mab\.|gpay-|stk-|yespay|ezetap|pinelabs|razorpay|rzp)/.test(local) || /^\d{6,}/.test(local) && !/^\d{10}$/.test(local)) {
    return 'QR Merchant';
  }
  if (/^\d{10}$/.test(local)) return `+91 ${local}`;
  const word = local.split(/[.\-_]/)[0].replace(/\d+$/, '');
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : vpa;
}

function detectCounterparty(text: string, type: TxnType): { merchant?: string; vpa?: string } {
  const vpaMatch = text.match(VPA_RE);
  const vpa = vpaMatch ? vpaMatch[0] : undefined;
  const isVpaLike = (s: string) => VPA_RE.test(s);

  const tryPatterns: RegExp[] = [
    /UPI\/(?:P2[MA]|CR|DR)\/\d+\/([^/]+?)(?:\/|\s+Not\b|\s+Avl|[.]|$)/i, // Axis: UPI/P2M/1234/BLINKIT
    /;\s*([A-Za-z0-9 .&'@_-]{2,40}?)\s+credited/i, // ICICI: ; ZOMATO credited
    /\btrf\s+(?:to|from)\s+(.+?)(?=\s+(?:Ref\w*|on)\b|[.]|$)/i, // SBI
    /\bInfo[:\s]+(?:NEFT|IMPS|UPI|BY)?[-/\s]*(.+?)(?=[.]|\s+Avl|\s+Bal|$)/i, // NEFT info
  ];
  if (type === 'debit') {
    tryPatterns.push(
      new RegExp(String.raw`\bat\s+([A-Za-z][^\n]{1,50}?)` + STOP_AFTER, 'i'),
      new RegExp(String.raw`\bto\s+(?!your\b|a\/c|ac\b|account\b)(?:VPA\s+)?([A-Za-z0-9][^\n]{1,50}?)` + STOP_AFTER, 'i'),
      new RegExp(String.raw`\btowards\s+([A-Za-z][^\n]{1,40}?)` + STOP_AFTER, 'i'),
    );
  } else {
    tryPatterns.push(
      new RegExp(String.raw`\bfrom\s+(?!your\b|a\/c|ac\b|account\b|[A-Z]+\s+Bank\b)(?:VPA\s+)?([A-Za-z0-9][^\n]{1,50}?)` + STOP_AFTER, 'i'),
      new RegExp(String.raw`\bby\s+(?!a\/c linked)(?:NEFT|IMPS|RTGS|UPI)?[-/\s]*([A-Za-z][^\n]{1,50}?)` + STOP_AFTER, 'i'),
      /linked to VPA\s+(\S+@\S+?)(?=[\s)(.]|$)/i,
    );
  }
  for (const p of tryPatterns) {
    const m = text.match(p);
    if (!m) continue;
    const raw = m[1].trim();
    if (!raw || /^(rs|inr|your|the|a\/c|ac|account|bank)\b/i.test(raw)) continue;
    if (/^\d[\d:,.]*$/.test(raw)) continue;
    if (isVpaLike(raw)) {
      const v = raw.match(VPA_RE)![0];
      return { merchant: nameFromVpa(v), vpa: v };
    }
    const name = cleanName(raw.replace(/^(NEFT|IMPS|RTGS|UPI)[-/\s]*/i, '').replace(/[-/]?[A-Z0-9]{10,}.*$/, ''));
    if (name.length >= 2) return { merchant: name, vpa };
  }
  if (vpa) return { merchant: nameFromVpa(vpa), vpa };
  return { vpa };
}

// ---------- dates ----------
function parseSmsDate(text: string, receivedAt: number): number {
  let y: number | undefined, mo: number | undefined, d: number | undefined;
  let m: RegExpMatchArray | null = null;
  const iso = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    y = +iso[1]; mo = +iso[2] - 1; d = +iso[3];
  } else if ((m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/))) {
    d = +m[1]; mo = +m[2] - 1; y = +m[3];
  } else if ((m = text.match(/\b(\d{1,2})[-\s]?([A-Za-z]{3,4})[-\s,]?\s?(\d{2,4})\b/))) {
    const mon = MONTHS[m[2].toLowerCase()];
    if (mon !== undefined) { d = +m[1]; mo = mon; y = +m[3]; }
  }
  if (y === undefined || mo === undefined || d === undefined || mo > 11 || d > 31 || d < 1) return receivedAt;
  if (y < 100) y += 2000;
  const time = text.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\b/i);
  let hh = 12, mm = 0, ss = 0;
  const rec = new Date(receivedAt);
  const sameDay = rec.getFullYear() === y && rec.getMonth() === mo && rec.getDate() === d;
  if (time) {
    hh = +time[1]; mm = +time[2]; ss = time[3] ? +time[3] : 0;
    if (time[4]) { const pm = /pm/i.test(time[4]); if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
  } else if (sameDay) {
    return receivedAt; // SMS only has a date — the phone's receive time is more precise
  }
  const ts = new Date(y, mo, d, hh, mm, ss).getTime();
  // guard against nonsense (e.g. a date in the future or an old reference date)
  if (Number.isNaN(ts) || ts > receivedAt + 36 * 3600e3 || ts < receivedAt - 400 * 86400e3) return receivedAt;
  return ts;
}

// ---------- main ----------
export function parseSms(input: SmsInput): ParseResult {
  const raw = input.body ?? '';
  const text = raw.replace(/\s+/g, ' ').trim();
  const receivedAt = input.receivedAt ?? Date.now();

  if (OTP_RE.test(text)) return { ok: false, reason: 'otp' };
  const type = detectType(text);
  if (!type) return { ok: false, reason: PROMO_RE.test(text) ? 'promo' : 'not_transaction' };
  if (FAILED_RE.test(text) && !(type === 'credit' && /\b(has been|is|was)\s+(reversed|refunded|credited)\b/i.test(text))) return { ok: false, reason: 'failed_txn' };
  if (FUTURE_RE.test(text) && !/\b(has been|was|is)\s+(successfully\s+)?(debited|credited|paid)\b/i.test(text)) {
    return { ok: false, reason: 'future_debit' };
  }
  if (PROMO_RE.test(text) && !/\b(debited|credited|spent|withdrawn)\b/i.test(text)) return { ok: false, reason: 'promo' };

  const amount = findAmount(text);
  if (!amount) return { ok: false, reason: 'no_amount' };

  const bank = detectBank(text, input.sender);
  const { merchant, vpa } = detectCounterparty(text, type);

  return {
    ok: true,
    data: {
      type,
      amount: Math.round(amount * 100) / 100,
      bank: bank.name,
      bankCode: bank.code,
      accountLast4: detectAccount(text),
      accountKind: detectAccountKind(text, bank.kind),
      merchant,
      vpa,
      channel: detectChannel(text),
      refNo: detectRef(text),
      date: parseSmsDate(text, receivedAt),
      balance: detectBalance(text),
      availableLimit: detectAvailableLimit(text),
      raw,
      sender: input.sender,
    },
  };
}

/** Cheap pre-filter so we don't run the full parser on every personal message. */
export function looksFinancial(body: string): boolean {
  return /(Rs\.?|INR|₹)\s*[0-9]|debited|credited|spent|withdrawn/i.test(body);
}
