// Generates ~3 months of realistic Indian bank SMS (5 accounts, 1 credit card) so the app
// can be tried without real messages. These go through the real parser — nothing is pre-parsed.

import type { SmsInput } from '@/engine';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number) => String(n).padStart(2, '0');
const yy = (d: Date) => p2(d.getFullYear() % 100);
const dmy = (d: Date, sep: string) => `${p2(d.getDate())}${sep}${p2(d.getMonth() + 1)}${sep}${yy(d)}`;
const dMonYY = (d: Date) => `${p2(d.getDate())}${MON[d.getMonth()]}${yy(d)}`;
const dDashMon = (d: Date) => `${p2(d.getDate())}-${MON[d.getMonth()]}-${yy(d)}`;
const hms = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function generateDemoSms(now = Date.now(), days = 95): SmsInput[] {
  const r = rng(42);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const between = (a: number, b: number) => Math.round(a + r() * (b - a));
  let refSeq = 633000000000 + Math.floor(r() * 9e8);
  const ref = () => String(refSeq++);
  const out: SmsInput[] = [];
  let hdfcBal = 21210.5;

  const at = (day: Date, h: number, m: number) => {
    const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, between(0, 59));
    return d;
  };
  const push = (sender: string, body: string, d: Date) => {
    if (d.getTime() <= now) out.push({ sender, body, receivedAt: d.getTime() });
  };

  // ---- message templates per account ----
  const hdfcSend = (amt: number, to: string, d: Date) => {
    hdfcBal -= amt;
    push('VM-HDFCBK', `Sent Rs.${money(amt)}\nFrom HDFC Bank A/C *7788\nTo ${to}\nOn ${dmy(d, '/')}\nRef ${ref()}\nNot You?\nCall 18002586161/SMS BLOCK UPI to 7308080808`, d);
  };
  const hdfcRecv = (amt: number, vpa: string, d: Date) =>
    push('VM-HDFCBK', `Money Received - INR ${money(amt)} in your HDFC Bank A/c xx7788 on ${dmy(d, '-')} by A/c linked to VPA ${vpa} (UPI Ref No ${ref()}).`, d);
  const sbiDebit = (amt: number, to: string, d: Date) =>
    push('JD-SBIUPI-S', `Dear UPI user A/C X4521 debited by ${amt.toFixed(1)} on date ${dMonYY(d)} trf to ${to} Refno ${ref()}. If not u? call 1800111109. -SBI`, d);
  const sbiCredit = (amt: number, from: string, d: Date, refNo = ref()) =>
    push('BZ-SBIINB', `Dear SBI User, your A/c X4521-credited by Rs.${amt} on ${dMonYY(d)} transfer from ${from} Ref No ${refNo} -SBI`, d);
  const iciciDebit = (amt: number, to: string, d: Date) =>
    push('AX-ICICIT-S', `ICICI Bank Acct XX903 debited for Rs ${money(amt)} on ${dDashMon(d)}; ${to} credited. UPI:${ref()}. Call 18002662 for dispute. SMS BLOCK 903 to 9215676766.`, d);
  let cardAvail = 150000;
  const card = (amt: number, at_: string, d: Date) => {
    cardAvail = Math.max(5000, cardAvail - amt);
    push('VM-HDFCBK', `Spent Rs.${money(amt)} On HDFC Bank Card 5566 At ${at_} On ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}:${hms(d)}. Avl Lmt: Rs.${money(cardAvail)}. Not You? To Block+Reissue Call 18002323232/SMS BLOCK CC 5566 to 7308080808`, d);
  };
  const axis = (amt: number, merch: string, d: Date) =>
    push('AD-AXISBK', `INR ${money(amt)} debited\nA/c no. XX2211\n${dmy(d, '-')}, ${hms(d)}\nUPI/P2M/${ref()}/${merch}\nNot you? SMS BLOCKUPI Cust ID to 919951860002\nAxis Bank`, d);
  const kotak = (amt: number, vpa: string, d: Date) =>
    push('VK-KOTAKB', `Sent Rs.${money(amt)} from Kotak Bank AC X3344 to ${vpa} on ${dmy(d, '-')}.UPI Ref ${ref()}. Not you, https://kotak.com/KBANKT/Fraud`, d);

  const start = new Date(now - days * 86400e3);
  for (let day = new Date(start.getFullYear(), start.getMonth(), start.getDate()); day.getTime() <= now; day.setDate(day.getDate() + 1)) {
    const dom = day.getDate();
    const isCurrentMonth = day.getMonth() === new Date(now).getMonth() && day.getFullYear() === new Date(now).getFullYear();

    // Daily milk & dairy
    if (r() < 0.9) kotak(pick([62, 64, 68]), pick(['countrydelight@ybl', 'countrydelight@ybl', 'motherdairy.store@paytm']), at(day, 7, between(0, 40)));

    // Salary on the 1st + self transfer on the 2nd
    if (dom === 1) {
      const prevMonth = MON[(day.getMonth() + 11) % 12].toUpperCase();
      hdfcBal += 85000;
      push('VM-HDFCBK', `Update! INR 85,000.00 deposited in HDFC Bank A/c XX7788 on ${p2(dom)}-${MON[day.getMonth()].toUpperCase()}-${yy(day)} for NEFT Cr-CITI0000001-ACME TECHNOLOGIES PVT LTD-SALARY ${prevMonth} ${yy(day)}.Avl bal INR ${money(hdfcBal)}. Cheque deposits in A/C are subject to clearing`, at(day, 9, 30));
      axis(649, 'NETFLIX COM', at(day, 0, 5));
      bills(day);
    }
    if (dom === 2) {
      const d1 = at(day, 10, 15);
      const shared = ref();
      push('VM-HDFCBK', `Sent Rs.10,000.00\nFrom HDFC Bank A/C *7788\nTo SELF SBI ACCOUNT\nOn ${dmy(d1, '/')}\nRef ${shared}\nNot You?\nCall 18002586161`, d1);
      sbiCredit(10000, 'ANKIT SHARMA', new Date(d1.getTime() + 2 * 60e3), shared);
    }
    if (dom === 5) hdfcSend(18000, 'NOBROKER RENT PAYMENT', at(day, 11, 2));
    if (dom === 7) iciciDebit(5000, 'ZERODHA BROKING LTD SIP', at(day, 10, 0));
    if (dom === 10) card(119, 'SPOTIFY INDIA', at(day, 6, 30));
    if (dom === 12) card(1499, 'CULTFIT HEALTHIFYME', at(day, 8, 10));
    if (dom === 15) push('JD-SBIINB', `Dear Customer, Rs.2000 withdrawn at SBI ATM S1AB000123 from A/cX4521 on ${dMonYY(day)} Transaction Number ${ref().slice(-4)}. Available Balance Rs.${money(between(8000, 15000))}. -SBI`, at(day, 18, 20));
    if (dom === 18 && isCurrentMonth === false && r() < 0.6) push('VM-HDFCBK', `Late payment fee of Rs.590.00 incl GST charged to HDFC Bank Credit Card 5566 on ${dmy(day, '-')}.`, at(day, 9, 0));
    if (dom === 27) {
      cardAvail = 150000;
      const amt = between(14000, 22000);
      iciciDebit(amt, 'HDFC CREDIT CARD BILL PAYMENT', at(day, 20, 0));
      push('VM-HDFCBK', `DEAR CARDMEMBER, PAYMENT OF Rs. ${amt}.00 RECEIVED TOWARDS YOUR CREDIT CARD ENDING WITH 5566 ON ${dmy(day, '-')}. YOUR AVAILABLE LIMIT IS Rs. 1,45,000.00`, at(day, 20, 40));
    }

    // Groceries every ~3 days
    if (r() < 0.33) {
      const which = r();
      if (which < 0.4) axis(between(180, 950), pick(['BLINKIT', 'ZEPTO MARKETPLACE', 'SWIGGY INSTAMART']), at(day, between(9, 21), between(0, 59)));
      else if (which < 0.7) sbiDebit(between(60, 480), pick(['SHREE GANESH KIRANA', 'SAI PROVISION STORE', 'FRESH VEGETABLE MART']), at(day, between(8, 20), between(0, 59)));
      else card(between(900, 3200), 'AVENUE SUPERMARTS DMART', at(day, between(11, 20), between(0, 59)));
    }
    // Food — more often this month so the app has something to warn about
    if (r() < (isCurrentMonth ? 0.6 : 0.38)) hdfcSend(between(160, 720), pick(['SWIGGY', 'ZOMATO', 'DOMINOS PIZZA', 'CHAAYOS CAFE']), at(day, pick([13, 20, 21, 22]), between(0, 59)));
    // Transport
    if (r() < 0.45) hdfcSend(between(45, 420), pick(['UBER INDIA', 'RAPIDO', 'NAMMA METRO BMRCL', 'OLA CABS']), at(day, pick([9, 10, 18, 19]), between(0, 59)));
    // Small QR payments (tea, auto, local shop)
    if (r() < 0.35) sbiDebit(between(10, 90), `paytmqr28100${between(10000, 99999)}@paytm`, at(day, between(8, 21), between(0, 59)));
    // Fuel weekly
    if (day.getDay() === 6 && r() < 0.8) card(between(600, 1500), 'HPCL FUEL STATION', at(day, 10, between(0, 59)));
    // Shopping
    if (r() < 0.1) card(between(399, 4999), pick(['AMAZON PAY INDIA', 'MYNTRA DESIGNS', 'FLIPKART INTERNET']), at(day, between(12, 23), between(0, 59)));
    // Pharmacy
    if (r() < 0.05) sbiDebit(between(120, 900), 'APOLLO PHARMACY', at(day, 19, between(0, 59)));
    // Friends
    if (r() < 0.06) hdfcSend(pick([200, 500, 1000, 5200]), pick(['AMIT KUMAR', 'ROHIT SINGH']), at(day, 21, between(0, 59)));
    if (r() < 0.05) hdfcRecv(pick([150, 250, 500]), pick(['priya.sharma@okaxis', 'rahul.verma@okicici']), at(day, 22, between(0, 59)));
    if (r() < 0.04) push('VM-HDFCBK', `Cashback of Rs.${pick([10, 25, 50])}.00 has been credited to your HDFC Bank A/c xx7788 on ${dmy(day, '-')}.`, at(day, 12, 0));
    if (r() < 0.03) push('VM-HDFCBK', `Refund of Rs.${money(between(299, 1299))} from MYNTRA has been credited to your HDFC Bank Credit Card ending 5566 on ${dmy(day, '-')}.`, at(day, 15, 0));

    // Noise that must be ignored
    if (r() < 0.08) push('VM-HDFCBK', `OTP for txn of Rs ${money(between(100, 3000))} at AMAZON on HDFC Bank card 5566 is ${between(100000, 999999)}. Valid for 5 mins. Do not share OTP.`, at(day, 14, 0));
    if (r() < 0.05) push('AD-AXISBK', 'Congratulations! You are pre-approved for a personal loan of up to Rs 5,00,000. Apply now: http://axbk.in/x', at(day, 11, 0));
  }

  function bills(day: Date) {
    sbiDebit(between(1200, 2400), 'BESCOM ELECTRICITY', at(day, 19, 10));
    hdfcSend(299, 'AIRTEL PREPAID RECHARGE', at(day, 19, 20));
    iciciDebit(999, 'JIO FIBER POSTPAID', at(day, 19, 30));
  }

  // a double charge for the card hub to catch
  const dd = new Date(now - 2 * 86400e3);
  hdfcSend(640, 'DOMINOS PIZZA', at(dd, 20, 31));
  hdfcSend(640, 'DOMINOS PIZZA', at(dd, 20, 33));

  // bills that are coming up — Hisaab turns these into reminders
  const n = new Date(now);
  const due = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 9);
  const nextMonth1 = new Date(n.getFullYear(), n.getMonth() + 1, 1);
  push('VM-HDFCBK', `Your HDFC Bank Credit Card 5566 statement is generated. Total due Rs 18,452.00, minimum due Rs 930.00. Payment due by ${dmy(due, '-')}. Pay via NetBanking/UPI.`, new Date(now - 3600e3));
  push('AD-AXISBK', `Rs 649.00 will be debited from your A/c XX2211 on ${dmy(nextMonth1, '-')} towards NETFLIX mandate. Maintain sufficient balance.`, new Date(now - 2 * 3600e3));
  push('VM-ICICIT', `Rs 5,000.00 will be debited from your A/c XX903 on ${dmy(new Date(n.getFullYear(), n.getMonth(), Math.max(n.getDate() + 2, 7)), '-')} towards ZERODHA SIP mandate.`, new Date(now - 3 * 3600e3));

  return out.sort((a, b) => (a.receivedAt ?? 0) - (b.receivedAt ?? 0));
}
