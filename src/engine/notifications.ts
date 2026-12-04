// Parses payment notifications from UPI apps (Google Pay, PhonePe, Paytm, BHIM, CRED, Amazon Pay)
// and bank apps. Notifications often carry the REAL shop name ("Paid ₹40 to Sharma Tea Stall")
// while the bank SMS only has a QR code UPI id — so we use them to enrich SMS transactions too.

import { categorize, type UserRules } from './categorizer';
import { detectBank } from './banks';
import type { ParsedSms } from './types';

export interface AppNotification {
  pkg: string; // Android package name
  title: string;
  text: string;
  postedAt: number;
}

export const UPI_APPS: Record<string, string> = {
  'com.google.android.apps.nbu.paisa.user': 'Google Pay',
  'com.phonepe.app': 'PhonePe',
  'net.one97.paytm': 'Paytm',
  'in.org.npci.upiapp': 'BHIM',
  'com.dreamplug.androidapp': 'CRED',
  'in.amazon.mShop.android.shopping': 'Amazon Pay',
  'com.mobikwik_new': 'MobiKwik',
  'com.freecharge.android': 'Freecharge',
  'money.super.payments': 'super.money',
  'com.navi.android': 'Navi',
  'com.whatsapp': 'WhatsApp Pay',
  // bank apps
  'com.snapwork.hdfc': 'HDFC Bank',
  'com.csam.icici.bank.imobile': 'ICICI iMobile',
  'com.sbi.lotusintouch': 'SBI YONO',
  'com.sbi.upi': 'BHIM SBI Pay',
  'com.axis.mobile': 'Axis Mobile',
  'com.msf.kbank.mobile': 'Kotak',
  'com.idfcfirstbank.optimus': 'IDFC FIRST',
  'com.fss.pnbpsp': 'PNB',
  'com.bankofbaroda.mconnect': 'bob World',
  'money.jupiter': 'Jupiter',
  'com.fi.money': 'Fi',
};

export const isPaymentApp = (pkg: string) => pkg in UPI_APPS;

const AMT = /(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;
const REJECT = /\b(request(ed|s)?|reminder|offer|win|cashback up to|get up to|failed|pending|declined|could not|expired|due|bill is|scratch|reward points|otp|verify)\b/i;

const clean = (s: string) =>
  s.replace(/[.!]+$/, '').replace(/\s{2,}/g, ' ').trim().replace(/\b([A-Z])([A-Z]+)\b/g, (_, a: string, b: string) => a + b.toLowerCase());

export function parseNotification(n: AppNotification): ParsedSms | null {
  const app = UPI_APPS[n.pkg];
  if (!app) return null;
  const text = `${n.title} ${n.text}`.replace(/\s+/g, ' ').trim();
  if (REJECT.test(text)) return null;
  // the title usually holds the whole story ("₹40 paid to Sharma Tea Stall"); the body adds bank info
  const main = AMT.test(n.title) ? n.title.replace(/\s+/g, ' ').trim() : text;
  const am = main.match(AMT);
  if (!am) return null;
  const amount = parseFloat(am[1].replace(/,/g, ''));
  if (!(amount > 0)) return null;

  let type: 'debit' | 'credit' | undefined;
  let who: string | undefined;
  let m: RegExpMatchArray | null;
  if ((m = main.match(/^(.+?)\s+(?:has\s+)?(?:paid|sent)\s+you\b/i)) || (m = main.match(/(?:received|got)\s+.*?\bfrom\s+(.+?)(?:\s+(?:in|on|to|via)\b|[.!]|$)/i))) {
    type = 'credit';
    who = m[1];
  } else if ((m = main.match(/\b(?:paid|sent|payment of .*? to|transferred)\b.*?\bto\s+(.+?)(?:\s+(?:from|using|via|on|is|was)\b|[.!]|$)/i))) {
    type = 'debit';
    who = m[1];
  } else if ((m = main.match(/payment to\s+(.+?)\s+(?:was\s+)?successful/i))) {
    type = 'debit';
    who = m[1];
  } else if (/\b(credited|received|added)\b/i.test(main)) {
    type = 'credit';
  } else if (/\b(debited|paid|spent|sent)\b/i.test(main)) {
    type = 'debit';
  }
  if (!type) return null;
  if (who) who = clean(who.replace(AMT, '').replace(/^₹\s*\S+\s*/, ''));

  const bank = detectBank(text);
  return {
    type,
    amount: Math.round(amount * 100) / 100,
    bank: bank.code !== 'OTHER' ? bank.name : app,
    bankCode: bank.code !== 'OTHER' ? bank.code : app.toUpperCase().replace(/[^A-Z]/g, ''),
    accountKind: bank.code !== 'OTHER' ? 'bank' : 'app',
    merchant: who || undefined,
    channel: 'UPI',
    date: n.postedAt,
    raw: text,
    sender: app,
  };
}

export function categorizeNotification(p: ParsedSms, rules?: UserRules) {
  return categorize(p, rules);
}
