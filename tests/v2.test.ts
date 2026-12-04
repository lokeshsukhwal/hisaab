/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ask, ingest, ingestParsed, parseNotification, parseStatement, parseUpcoming, periodBuckets, periodWindow, type Transaction } from '../src/engine';

const NOW = new Date(2026, 11, 3, 18, 0).getTime();

test('Google Pay / PhonePe / Paytm notifications', () => {
  const g = parseNotification({ pkg: 'com.google.android.apps.nbu.paisa.user', title: '₹40 paid to Sharma Tea Stall', text: 'Payment successful', postedAt: NOW });
  assert.equal(g?.type, 'debit'); assert.equal(g?.amount, 40); assert.equal(g?.merchant, 'Sharma Tea Stall');
  const p = parseNotification({ pkg: 'com.phonepe.app', title: 'Received ₹500 from RAHUL VERMA', text: 'Money added to your HDFC Bank account', postedAt: NOW });
  assert.equal(p?.type, 'credit'); assert.equal(p?.merchant, 'Rahul Verma'); assert.equal(p?.bankCode, 'HDFC');
  const y = parseNotification({ pkg: 'net.one97.paytm', title: 'Paid Rs.250 to Swiggy', text: 'from SBI a/c', postedAt: NOW });
  assert.equal(y?.merchant, 'Swiggy');
  const r = parseNotification({ pkg: 'com.google.android.apps.nbu.paisa.user', title: 'Amit Kumar paid you ₹1,200', text: '', postedAt: NOW });
  assert.equal(r?.type, 'credit'); assert.equal(r?.amount, 1200); assert.equal(r?.merchant, 'Amit Kumar');
  assert.equal(parseNotification({ pkg: 'com.phonepe.app', title: 'Zomato requested ₹300', text: 'Pay now', postedAt: NOW }), null);
  assert.equal(parseNotification({ pkg: 'com.whatsapp.unknown', title: 'Paid ₹10', text: '', postedAt: NOW }), null);
});

test('notification gives the real shop name to a QR-code SMS', () => {
  const sms = ingest([{ body: 'Dear UPI user A/C X4521 debited by 40.0 on date 03Dec26 trf to paytmqr281005050101@paytm Refno 633755556666. -SBI', sender: 'JD-SBIUPI', receivedAt: NOW }], [], 'sms');
  assert.equal(sms.added[0].merchant, 'QR Merchant');
  const n = parseNotification({ pkg: 'com.google.android.apps.nbu.paisa.user', title: '₹40 paid to Sharma Tea Stall', text: '', postedAt: NOW + 30e3 })!;
  const merged = ingestParsed([n], sms.ledger, 'notification');
  assert.equal(merged.added.length, 0);
  assert.equal(merged.ledger.length, 1);
  assert.equal(merged.ledger[0].merchant, 'Sharma Tea Stall');
  assert.equal(merged.ledger[0].accountLast4, '4521');
  assert.equal(merged.ledger[0].viaApp, 'Google Pay');
});

test('bank statement CSV import (HDFC style)', () => {
  const csv = `HDFC BANK Ltd.,,,,,,
Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
01/12/26,UPI-ZOMATO LIMITED-ZOMATO@HDFCBANK-HDFC0000001-633612341234-PAYMENT FROM PHONE,0000633612341234,01/12/26,"1,250.00",,"98,000.00"
01/12/26,NEFT CR-CITI0000001-ACME TECHNOLOGIES PVT LTD-SALARY NOV,CITIN26123456,01/12/26,,"85,000.00","1,83,000.00"
02/12/26,UPI-RAHUL VERMA-rahul.verma@okaxis-UTIB0001-633600000001-UPI,0000633600000001,02/12/26,500.00,,"1,82,500.00"
`;
  const r = parseStatement(csv, 'HDFC Bank', '7788');
  assert.equal(r.rows.length, 3);
  assert.deepEqual(r.rows.map((x) => [x.type, x.amount]), [['debit', 1250], ['credit', 85000], ['debit', 500]]);
  assert.equal(r.rows[0].merchant, 'Zomato Limited');
  assert.equal(r.rows[2].merchant, 'Rahul Verma');
  const led = ingestParsed(r.rows, [], 'statement');
  assert.deepEqual(led.added.map((t) => t.category), ['food', 'salary', 'transfer_out']);
});

test('upcoming card dues and autopays', () => {
  const cc = parseUpcoming('Your HDFC Bank Credit Card 5566 statement is generated. Total due Rs 12,340.00, minimum due Rs 620.00. Payment due by 15-12-26.', 'VM-HDFCBK', NOW);
  assert.equal(cc?.kind, 'card_due'); assert.equal(cc?.amount, 12340); assert.equal(cc?.minDue, 620);
  assert.equal(new Date(cc!.dueDate).getDate(), 15);
  const ap = parseUpcoming('Rs 649.00 will be debited from your A/c XX2211 on 01-01-27 towards NETFLIX mandate.', 'AD-AXISBK', NOW);
  assert.equal(ap?.kind, 'autopay'); assert.equal(ap?.name, 'Netflix'); assert.equal(ap?.amount, 649);
});

test('periods and buckets', () => {
  const q = periodWindow('quarter', NOW, 0);
  assert.equal(q.label, 'Q4 2026');
  const y = periodWindow('year', NOW, -1);
  assert.equal(y.label, '2025');
  const w = periodWindow('week', NOW, 0);
  assert.equal(new Date(w.from).getDay(), 1); // Monday
  assert.equal(periodBuckets([], 'year', periodWindow('year', NOW)).length, 12);
});

function sample(): Transaction[] {
  const msgs = [
    { body: 'Sent Rs.349.00 From HDFC Bank A/C *7788 To SWIGGY On 03/12/26 Ref 633798765432', receivedAt: NOW - 3600e3 },
    { body: 'Sent Rs.500.00 From HDFC Bank A/C *7788 To ZOMATO On 15/11/26 Ref 633798765400', receivedAt: new Date(2026, 10, 15).getTime() },
    { body: 'Update! INR 85,000.00 deposited in HDFC Bank A/c XX7788 on 01-DEC-26 for NEFT Cr-CITI0000001-ACME TECHNOLOGIES PVT LTD-SALARY NOV 26.Avl bal INR 1,02,345.50.', receivedAt: new Date(2026, 11, 1, 9).getTime() },
  ];
  return ingest(msgs, [], 'sms').ledger;
}

test('Ask Hisaab answers money questions', () => {
  const tx = sample();
  const ctx = { now: NOW, persona: 'salaried' as const, budgets: {}, savingsGoalPct: 0.2 };
  assert.match(ask('How much did I spend on food last month?', tx, ctx).text, /₹500/);
  assert.match(ask('how much did i spend on swiggy this month', tx, ctx).text, /₹349/);
  assert.match(ask('How much did I earn this month?', tx, ctx).text, /₹85,000/);
  assert.match(ask('Can I afford 5000 this week?', tx, ctx).text, /^Yes/);
  assert.match(ask('what is my balance', tx, ctx).text, /₹1,02,346/);
  assert.match(ask('how many times did I order zomato in november', tx, ctx).text, /^1 payment/);
});
