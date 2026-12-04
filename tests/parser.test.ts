/// <reference types="node" />
// Run: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { categorize, ingest, markSelfTransfers, parseSms, type CategoryId, type TxnType } from '../src/engine';

const NOW = new Date(2026, 11, 3, 18, 0).getTime(); // 3 Dec 2026, 6 pm

interface Case {
  name: string;
  sender: string;
  body: string;
  type: TxnType;
  amount: number;
  bank: string;
  last4?: string;
  merchantIncludes?: string;
  category: CategoryId;
  kind?: string;
  balance?: number;
  ref?: string;
}

const CASES: Case[] = [
  {
    name: 'SBI UPI debit to kirana',
    sender: 'JD-SBIUPI-S',
    body: 'Dear UPI user A/C X4521 debited by 120.0 on date 03Dec26 trf to SHREE GANESH KIRANA Refno 633712345678. If not u? call 1800111109. -SBI',
    type: 'debit', amount: 120, bank: 'SBI', last4: '4521', merchantIncludes: 'Kirana', category: 'groceries', ref: '633712345678',
  },
  {
    name: 'HDFC UPI sent to Swiggy',
    sender: 'VM-HDFCBK',
    body: 'Sent Rs.349.00\nFrom HDFC Bank A/C *7788\nTo SWIGGY\nOn 03/12/26\nRef 633798765432\nNot You?\nCall 18002586161/SMS BLOCK UPI to 7308080808',
    type: 'debit', amount: 349, bank: 'HDFC', last4: '7788', merchantIncludes: 'Swiggy', category: 'food',
  },
  {
    name: 'ICICI debit with "credited" merchant',
    sender: 'AX-ICICIT-S',
    body: 'ICICI Bank Acct XX903 debited for Rs 1,250.00 on 02-Dec-26; ZOMATO LIMITED credited. UPI:633611112222. Call 18002662 for dispute. SMS BLOCK 903 to 9215676766.',
    type: 'debit', amount: 1250, bank: 'ICICI', last4: '903', merchantIncludes: 'Zomato', category: 'food',
  },
  {
    name: 'Axis UPI P2M Blinkit',
    sender: 'AD-AXISBK',
    body: 'INR 486.00 debited\nA/c no. XX2211\n03-12-26, 09:14:22\nUPI/P2M/633555554444/BLINKIT\nNot you? SMS BLOCKUPI Cust ID to 919951860002\nAxis Bank',
    type: 'debit', amount: 486, bank: 'AXIS', last4: '2211', merchantIncludes: 'Blinkit', category: 'groceries',
  },
  {
    name: 'Kotak UPI to milk VPA',
    sender: 'VK-KOTAKB',
    body: 'Sent Rs.62.00 from Kotak Bank AC X3344 to countrydelight@ybl on 03-12-26.UPI Ref 633400001111. Not you, https://kotak.com/KBANKT/Fraud',
    type: 'debit', amount: 62, bank: 'KOTAK', last4: '3344', category: 'dairy',
  },
  {
    name: 'HDFC credit card spend at Amazon',
    sender: 'VM-HDFCBK',
    body: 'Spent Rs.2,499 On HDFC Bank Card 5566 At AMAZON PAY INDIA On 2026-12-01:21:13:45.Not You? To Block+Reissue Call 18002323232/SMS BLOCK CC 5566 to 7308080808',
    type: 'debit', amount: 2499, bank: 'HDFC', last4: '5566', kind: 'credit_card', category: 'shopping',
  },
  {
    name: 'Salary credit via NEFT',
    sender: 'VM-HDFCBK',
    body: 'Update! INR 85,000.00 deposited in HDFC Bank A/c XX7788 on 01-DEC-26 for NEFT Cr-CITI0000001-ACME TECHNOLOGIES PVT LTD-SALARY NOV 26.Avl bal INR 1,02,345.50. Cheque deposits in A/C are subject to clearing',
    type: 'credit', amount: 85000, bank: 'HDFC', last4: '7788', category: 'salary', balance: 102345.5,
  },
  {
    name: 'UPI money received from friend',
    sender: 'VM-HDFCBK',
    body: 'Money Received - INR 500.00 in your HDFC Bank A/c xx7788 on 02-12-26 by A/c linked to VPA rahul.verma@okaxis (UPI Ref No 633612341234).',
    type: 'credit', amount: 500, bank: 'HDFC', last4: '7788', merchantIncludes: 'Rahul', category: 'transfer_in',
  },
  {
    name: 'SBI credit from a person',
    sender: 'BZ-SBIINB',
    body: 'Dear SBI User, your A/c X4521-credited by Rs.20 on 03Dec26 transfer from PRIYA SHARMA Ref No 633799990000 -SBI',
    type: 'credit', amount: 20, bank: 'SBI', last4: '4521', merchantIncludes: 'Priya', category: 'transfer_in',
  },
  {
    name: 'ATM withdrawal with balance',
    sender: 'JM-PNBSMS',
    body: 'A/c XX9876 debited INR 2,000.00 Dt 29-11-26 13:05:10 thru ATM WDL at PNB ATM CONNAUGHT PLACE. Avl Bal INR 15,230.40 -PNB',
    type: 'debit', amount: 2000, bank: 'PNB', last4: '9876', category: 'cash_withdrawal', balance: 15230.4,
  },
  {
    name: 'Credit card bill paid from bank',
    sender: 'AX-ICICIT-S',
    body: 'ICICI Bank Acct XX903 debited for Rs 15,000.00 on 28-Nov-26; HDFC CREDIT CARD BILL PAYMENT credited. UPI:633100002222.',
    type: 'debit', amount: 15000, bank: 'ICICI', category: 'cc_bill',
  },
  {
    name: 'Card says payment received',
    sender: 'VM-HDFCBK',
    body: 'DEAR CARDMEMBER, PAYMENT OF Rs. 15000.00 RECEIVED TOWARDS YOUR CREDIT CARD ENDING WITH 5566 ON 28-11-2026. YOUR AVAILABLE LIMIT IS Rs. 1,45,000.00',
    type: 'credit', amount: 15000, bank: 'HDFC', last4: '5566', category: 'cc_bill',
  },
  {
    name: 'Refund on card',
    sender: 'VM-HDFCBK',
    body: 'Refund of Rs.799.00 from MYNTRA has been credited to your HDFC Bank Credit Card ending 5566 on 30-11-26.',
    type: 'credit', amount: 799, bank: 'HDFC', category: 'refund',
  },
  {
    name: 'Electricity bill via BBPS',
    sender: 'VM-SBIUPI',
    body: 'Dear UPI user A/C X4521 debited by 1840.0 on date 25Nov26 trf to BESCOM Refno 632900001111. If not u? call 1800111109. -SBI',
    type: 'debit', amount: 1840, bank: 'SBI', category: 'bills',
  },
  {
    name: 'Netflix autopay',
    sender: 'AD-AXISBK',
    body: 'INR 649.00 debited A/c no. XX2211 01-12-26, 00:05:10 UPI/P2M/633000123456/NETFLIX COM Not you? SMS BLOCKUPI Cust ID to 919951860002 Axis Bank',
    type: 'debit', amount: 649, bank: 'AXIS', category: 'entertainment',
  },
  {
    name: 'Paid a person (P2P)',
    sender: 'VM-HDFCBK',
    body: 'Sent Rs.5,200.00 From HDFC Bank A/C *7788 To AMIT KUMAR On 02/12/26 Ref 633622223333 Not You? Call 18002586161',
    type: 'debit', amount: 5200, bank: 'HDFC', merchantIncludes: 'Amit', category: 'transfer_out',
  },
  {
    name: 'QR merchant via paytm VPA',
    sender: 'JD-SBIUPI',
    body: 'Dear UPI user A/C X4521 debited by 45.0 on date 03Dec26 trf to paytmqr281005050101xyz@paytm Refno 633755556666. If not u? call 1800111109. -SBI',
    type: 'debit', amount: 45, bank: 'SBI', merchantIncludes: 'QR', category: 'other_expense',
  },
];

for (const c of CASES) {
  test(c.name, () => {
    const r = parseSms({ body: c.body, sender: c.sender, receivedAt: NOW });
    assert.ok(r.ok, `should parse: ${!r.ok ? r.reason : ''}`);
    if (!r.ok) return;
    const p = r.data;
    assert.equal(p.type, c.type, 'type');
    assert.equal(p.amount, c.amount, 'amount');
    assert.equal(p.bankCode, c.bank, 'bank');
    if (c.last4) assert.equal(p.accountLast4, c.last4, 'account');
    if (c.kind) assert.equal(p.accountKind, c.kind, 'kind');
    if (c.merchantIncludes) assert.match(p.merchant ?? '', new RegExp(c.merchantIncludes, 'i'), `merchant was "${p.merchant}"`);
    if (c.balance !== undefined) assert.equal(p.balance, c.balance, 'balance');
    if (c.ref) assert.equal(p.refNo, c.ref, 'ref');
    assert.equal(categorize(p), c.category, `category (merchant "${p.merchant}", vpa "${p.vpa}")`);
  });
}

const REJECTS: [string, string][] = [
  ['OTP', 'OTP for txn of Rs 2,499.00 at AMAZON on HDFC Bank card 5566 is 482913. Valid for 5 mins. Do not share OTP.'],
  ['Failed txn', 'Your UPI transaction of Rs 300.00 to SWIGGY has failed. Money if debited will be refunded in 3 days.'],
  ['Bill reminder', 'Your HDFC Bank Credit Card 5566 statement is generated. Total due Rs 12,340.00, minimum due Rs 620.00. Payment due by 15-12-26.'],
  ['Future autopay', 'Rs 649.00 will be debited from your A/c XX2211 on 01-01-27 towards NETFLIX mandate.'],
  ['Promo', 'Congratulations! You are pre-approved for a personal loan of up to Rs 5,00,000. Apply now: http://x.co'],
  ['UPI collect request', 'ZOMATO has requested money of Rs 250.00 from you on Google Pay. Approve only if you trust the requester.'],
  ['Personal chat', 'Bhai kal milte hai, 5 baje'],
];
for (const [name, body] of REJECTS) {
  test(`rejects: ${name}`, () => {
    const r = parseSms({ body, receivedAt: NOW });
    assert.equal(r.ok, false);
  });
}

test('date parsing uses SMS date and time', () => {
  const r = parseSms({ body: 'INR 486.00 debited A/c no. XX2211 01-12-26, 09:14:22 UPI/P2M/633555554444/BLINKIT', receivedAt: NOW });
  assert.ok(r.ok);
  if (r.ok) {
    const d = new Date(r.data.date);
    assert.deepEqual([d.getDate(), d.getMonth(), d.getHours(), d.getMinutes()], [1, 11, 9, 14]);
  }
});

test('ingest removes duplicates and learns user rules', () => {
  const sms = { body: CASES[1].body, sender: CASES[1].sender, receivedAt: NOW };
  const first = ingest([sms, sms], [], 'sms');
  assert.equal(first.added.length, 1);
  assert.equal(first.duplicates, 1);
  const second = ingest([{ body: CASES[15].body, receivedAt: NOW }], [], 'sms', { amitkumar: 'rent' });
  assert.equal(second.added[0].category, 'rent');
});

test('self transfer between own accounts is detected', () => {
  const out = ingest(
    [
      { body: 'Sent Rs.10,000.00 From HDFC Bank A/C *7788 To SELF On 02/12/26 Ref 633600000001', receivedAt: NOW - 60e3 },
      { body: 'Dear SBI User, your A/c X4521-credited by Rs.10000 on 02Dec26 transfer from SELF Ref No 633600000001 -SBI', receivedAt: NOW },
    ],
    [],
    'sms',
  );
  const marked = markSelfTransfers(out.added);
  assert.ok(marked.every((t) => t.category === 'self_transfer'));
});

test('merchant names that start with stop words are kept whole', () => {
  const r = parseSms({ body: 'Sent Rs.300.00 From HDFC Bank A/C *7788 To ISHAAN ONKAR On 02/12/26 Ref 633622223399', receivedAt: NOW });
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.data.merchant, 'Ishaan Onkar');
  const refund = parseSms({ body: 'Refund of Rs.839.00 from MYNTRA has been credited to your HDFC Bank Credit Card ending 5566 on 03-12-26.', receivedAt: NOW });
  assert.ok(refund.ok);
  if (refund.ok) assert.equal(refund.data.merchant, 'Myntra');
});

test('SBI "Refno" is not part of the merchant name', () => {
  const r = parseSms({ body: 'Dear UPI user A/C X4521 debited by 75.0 on date 03Dec26 trf to RAMESH DOODH DAIRY Refno 633799991234. -SBI', receivedAt: NOW });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.data.merchant, 'Ramesh Doodh Dairy');
    assert.equal(categorize(r.data), 'dairy');
  }
});
