/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ask, cardSummaries, findDuplicateCharges, ingest, parseSms, sipFutureValue, tax80C, goalMonthly } from '../src/engine';

const NOW = Date.now();
const ctx = { now: NOW, persona: 'salaried' as const, budgets: {}, savingsGoalPct: 0.2 };

test('reads available credit limit from card SMS', () => {
  const r = parseSms({ body: 'Rs.2,499.00 spent on your SBI Credit Card ending 4321 at AMAZON on 03/12/26. Avl Lmt: Rs.47,501.00', sender: 'AD-SBICRD', receivedAt: NOW });
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.data.availableLimit, 47501); assert.equal(r.data.accountKind, 'credit_card'); assert.equal(r.data.amount, 2499); }
});

test('card hub: spend, limit and utilisation', () => {
  const d = new Date(NOW);
  const day = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear() % 100)}`;
  const led = ingest([{ body: `Rs.2,500.00 spent on your SBI Credit Card ending 4321 at AMAZON on ${day}. Avl Lmt: Rs.47,500.00`, sender: 'AD-SBICRD', receivedAt: NOW }], [], 'sms').ledger;
  const [c] = cardSummaries(led, [], NOW);
  assert.equal(c.spentThisCycle, 2500);
  assert.equal(c.totalLimit, 50000);
  assert.equal(Math.round((c.utilisation ?? 0) * 100), 5);
});

test('flags possible double charges', () => {
  const led = ingest([
    { body: 'Sent Rs.640.00 From HDFC Bank A/C *7788 To DOMINOS PIZZA On 03/12/26 Ref 633700000001', receivedAt: NOW - 120e3 },
    { body: 'Sent Rs.640.00 From HDFC Bank A/C *7788 To DOMINOS PIZZA On 03/12/26 Ref 633700000002', receivedAt: NOW - 60e3 },
  ], [], 'sms').ledger;
  assert.equal(findDuplicateCharges(led).length, 1);
});

test('SIP maths', () => {
  const r = sipFutureValue(5000, 10, 0.12);
  assert.equal(r.invested, 600000);
  assert.ok(r.value > 1150000 && r.value < 1170000, String(r.value)); // ≈ ₹11.6 lakh
});

test('goals and 80C', () => {
  assert.equal(goalMonthly({ id: 'g', name: 'Bike', target: 120000, saved: 0, deadline: NOW + 12 * 30.44 * 86400e3, icon: 'bicycle', createdAt: NOW }, NOW), 10000);
  const led = ingest([{ body: 'ICICI Bank Acct XX903 debited for Rs 12,500.00 on 02-Dec-26; MIRAE ELSS TAX SAVER FUND credited. UPI:633100001111.', sender: 'AX-ICICIT', receivedAt: NOW }], [], 'sms').ledger;
  assert.equal(tax80C(led, NOW).used, 12500);
});

test('Ask Hisaab: investing questions', () => {
  const led = ingest([{ body: 'Update! INR 85,000.00 deposited in HDFC Bank A/c XX7788 for NEFT Cr-ACME-SALARY.Avl bal INR 1,02,345.50.', receivedAt: NOW - 40 * 86400e3 }], [], 'sms').ledger;
  assert.match(ask('If I invest 5000 a month for 10 years?', led, ctx).text, /₹6,00,000/);
  assert.match(ask('where should I invest my money', led, ctx).text, /emergency|SIP|order/i);
  assert.match(ask('how much emergency fund do i need', led, ctx).text, /months of expenses/);
});
