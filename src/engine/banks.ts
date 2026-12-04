// Known Indian banks, cards and wallets.
// `senders` are the 6-letter DLT header codes that appear in SMS sender IDs
// like "VM-HDFCBK", "AX-ICICIT-S" or "JD-SBIUPI". `names` are matched in the body.

export interface BankInfo {
  code: string;
  name: string;
  senders: string[];
  names: RegExp;
  kind?: 'bank' | 'wallet';
}

export const BANKS: BankInfo[] = [
  { code: 'HDFC', name: 'HDFC Bank', senders: ['HDFCBK', 'HDFCBN', 'HDFCCC'], names: /\bHDFC\b/i },
  { code: 'ICICI', name: 'ICICI Bank', senders: ['ICICIB', 'ICICIT', 'ICICIO'], names: /\bICICI\b/i },
  { code: 'SBI', name: 'State Bank of India', senders: ['SBIINB', 'SBIUPI', 'SBMSMS', 'CBSSBI', 'SBIPSG', 'ATMSBI', 'SBICRD', 'SBIBNK'], names: /\b(SBI|State Bank)\b/i },
  { code: 'AXIS', name: 'Axis Bank', senders: ['AXISBK', 'AXISMR', 'AXISCC'], names: /\bAxis\b/i },
  { code: 'KOTAK', name: 'Kotak Mahindra Bank', senders: ['KOTAKB', 'KOTAK8', 'KMBANK'], names: /\bKotak\b/i },
  { code: 'PNB', name: 'Punjab National Bank', senders: ['PNBSMS', 'PUNBNK'], names: /\b(PNB|Punjab National)\b/i },
  { code: 'BOB', name: 'Bank of Baroda', senders: ['BOBSMS', 'BOBTXN', 'BARODA'], names: /\b(BoB|Bank of Baroda)\b/i },
  { code: 'CANARA', name: 'Canara Bank', senders: ['CANBNK', 'CNRBNK'], names: /\bCanara\b/i },
  { code: 'UNION', name: 'Union Bank of India', senders: ['UNIONB', 'UBOIND'], names: /\bUnion Bank\b/i },
  { code: 'BOI', name: 'Bank of India', senders: ['BOIIND', 'BOISMS'], names: /\bBank of India\b/i },
  { code: 'IDFC', name: 'IDFC FIRST Bank', senders: ['IDFCFB', 'IDFCBK'], names: /\bIDFC\b/i },
  { code: 'YES', name: 'Yes Bank', senders: ['YESBNK', 'YESBK'], names: /\bYes Bank\b/i },
  { code: 'INDUSIND', name: 'IndusInd Bank', senders: ['INDUSB', 'INDUSL'], names: /\bIndusInd\b/i },
  { code: 'FEDERAL', name: 'Federal Bank', senders: ['FEDBNK', 'FEDFIB'], names: /\bFederal Bank\b/i },
  { code: 'AU', name: 'AU Small Finance Bank', senders: ['AUBANK', 'AUBSMS'], names: /\bAU (Small Finance )?Bank\b/i },
  { code: 'INDIAN', name: 'Indian Bank', senders: ['INDBNK'], names: /\bIndian Bank\b/i },
  { code: 'IOB', name: 'Indian Overseas Bank', senders: ['IOBCHN', 'IOBBNK'], names: /\bIndian Overseas\b/i },
  { code: 'CENTRAL', name: 'Central Bank of India', senders: ['CENTBK', 'CBOIND'], names: /\bCentral Bank\b/i },
  { code: 'RBL', name: 'RBL Bank', senders: ['RBLBNK', 'RBLCRD'], names: /\bRBL\b/i },
  { code: 'IDBI', name: 'IDBI Bank', senders: ['IDBIBK'], names: /\bIDBI\b/i },
  { code: 'BANDHAN', name: 'Bandhan Bank', senders: ['BANDHN'], names: /\bBandhan\b/i },
  { code: 'AIRTEL', name: 'Airtel Payments Bank', senders: ['AIRBNK', 'ARTLPB'], names: /\bAirtel Payments\b/i },
  { code: 'PAYTM', name: 'Paytm Payments Bank', senders: ['PAYTMB', 'PYTMBK'], names: /\bPaytm Payments Bank\b/i },
  { code: 'JUPITER', name: 'Jupiter (Federal)', senders: ['JUPITR'], names: /\bJupiter\b/i },
  { code: 'SLICE', name: 'slice', senders: ['SLCEIT', 'SLICEB'], names: /\bslice\b/i },
  { code: 'AMEX', name: 'American Express', senders: ['AMEXIN'], names: /\bAmerican Express|Amex\b/i },
  { code: 'AMAZONPAY', name: 'Amazon Pay', senders: ['AMAZON', 'AMZPAY'], names: /\bAmazon Pay\b/i, kind: 'wallet' },
  { code: 'PAYTMW', name: 'Paytm Wallet', senders: ['PAYTM', 'iPaytm'], names: /\bPaytm Wallet\b/i, kind: 'wallet' },
  { code: 'MOBIKWIK', name: 'MobiKwik', senders: ['MOBIKW'], names: /\bMobiKwik\b/i, kind: 'wallet' },
];

const UNKNOWN: BankInfo = { code: 'OTHER', name: 'Other Bank', senders: [], names: /$^/ };

/** Find the bank from the SMS sender header first (most reliable), then the body. */
export function detectBank(body: string, sender?: string): BankInfo {
  if (sender) {
    const s = sender.toUpperCase().replace(/[^A-Z0-9]/g, '');
    for (const b of BANKS) {
      if (b.senders.some((code) => s.includes(code.toUpperCase()))) return b;
    }
  }
  // Prefer the bank mentioned next to "Bank" / "A/c" / "Card" wording
  for (const b of BANKS) {
    if (b.names.test(body)) return b;
  }
  return UNKNOWN;
}

export function bankByCode(code: string): BankInfo {
  return BANKS.find((b) => b.code === code) ?? UNKNOWN;
}
