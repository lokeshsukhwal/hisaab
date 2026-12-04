// Shared types for the Hisaab engine. Pure TypeScript — no React Native imports,
// so the same code runs on Android, iOS, web and in unit tests.

export type TxnType = 'debit' | 'credit';

export type Channel =
  | 'UPI'
  | 'Card'
  | 'NEFT'
  | 'IMPS'
  | 'RTGS'
  | 'ATM'
  | 'AutoPay'
  | 'Wallet'
  | 'Cash'
  | 'Other';

export type AccountKind = 'bank' | 'credit_card' | 'wallet' | 'cash' | 'app';

export type CategoryId =
  // spending
  | 'groceries'
  | 'dairy'
  | 'food'
  | 'shopping'
  | 'transport'
  | 'fuel'
  | 'bills'
  | 'rent'
  | 'entertainment'
  | 'health'
  | 'education'
  | 'travel'
  | 'personal_care'
  | 'emi'
  | 'investment'
  | 'insurance'
  | 'cc_bill'
  | 'cash_withdrawal'
  | 'transfer_out'
  | 'self_transfer'
  | 'fees'
  | 'other_expense'
  // income
  | 'salary'
  | 'business'
  | 'refund'
  | 'cashback'
  | 'interest'
  | 'transfer_in'
  | 'other_income';

/** What the parser pulls out of one SMS. */
export interface ParsedSms {
  type: TxnType;
  amount: number;
  bank: string; // e.g. "HDFC Bank"
  bankCode: string; // e.g. "HDFC"
  accountLast4?: string;
  accountKind: AccountKind;
  merchant?: string; // cleaned display name, e.g. "Swiggy" or "Rahul Kumar"
  vpa?: string; // UPI id if present, e.g. "swiggy@icici"
  channel: Channel;
  refNo?: string;
  date: number; // epoch ms
  balance?: number;
  /** credit card: available limit after this transaction, when the SMS says so */
  availableLimit?: number;
  raw: string;
  sender?: string;
}

export interface Transaction extends ParsedSms {
  id: string;
  category: CategoryId;
  note?: string;
  source: 'sms' | 'manual' | 'shortcut' | 'paste' | 'notification' | 'statement';
  /** which UPI app the payment was made with, when a notification told us */
  viaApp?: string;
  /** true when the debit/credit is money moving between the user's own accounts */
  isSelfTransfer?: boolean;
  createdAt: number;
}

export type Persona = 'student' | 'salaried' | 'business' | 'farmer' | 'homemaker' | 'other';

export interface SmsInput {
  body: string;
  sender?: string;
  /** when the phone received it (epoch ms) – used if the SMS has no date */
  receivedAt?: number;
}

export type ParseResult =
  | { ok: true; data: ParsedSms }
  | { ok: false; reason: 'not_transaction' | 'otp' | 'promo' | 'failed_txn' | 'future_debit' | 'no_amount' };
