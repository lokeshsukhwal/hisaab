// Picks a category for a parsed transaction — like a CA who knows every Indian merchant.
// Order: the user's own corrections > strong signals in the SMS > merchant dictionary
// > "is this a person?" heuristic > sensible default.

import type { CategoryId, ParsedSms } from './types';

type Rule = [CategoryId, RegExp];

// Merchant dictionary (matched against merchant name + UPI id + SMS text).
const MERCHANT_RULES: Rule[] = [
  ['dairy', /\b(dairy|milk|doodh|amul|mother ?dairy|nandini|country ?delight|akshayakalpa|heritage foods|gokul|aavin|milkbasket|milk ?mantra|sid'?s farm|verka|parag)\b/i],
  ['groceries', /\b(blinkit|grofers|zepto|big ?basket|bbnow|instamart|swiggy ?instamart|d-?mart|avenue supermarts|jiomart|reliance (fresh|smart|retail)|more retail|spencer'?s|nature'?s basket|star bazaar|ratnadeep|kirana|grocer(y|ies)|provision|general store|supermarket|super market|vegetable|sabzi|fruits?|flipkart minutes|dunzo|amazon fresh)\b/i],
  ['food', /\b(swiggy|zomato|eatsure|domino'?s|pizza|mcdonald|kfc|burger|subway|starbucks|chaayos|cafe|coffee|restaurant|dhaba|biryani|bakery|sweets|haldiram|barbeque|food|eatery|kitchen|chai|juice)\b/i],
  ['shopping', /\b(amazon|flipkart|myntra|ajio|meesho|nykaa|tata ?cliq|snapdeal|firstcry|lenskart|croma|reliance digital|vijay sales|decathlon|ikea|pepperfry|urban ?ladder|westside|zudio|trends|max fashion|pantaloons|lifestyle|h&m|uniqlo|boat|apple|samsung|mall|fashion|garments|footwear|electronics)\b/i],
  ['transport', /\b(uber|ola\b|olacabs|rapido|namma yatri|blu ?smart|metro|dmrc|bmrcl|mmrda|best bus|redbus|abhibus|fastag|parking|toll|auto ?rickshaw|cab)\b/i],
  ['fuel', /\b(petrol|diesel|fuel|hpcl|hindustan petroleum|iocl|indian ?oil|bpcl|bharat petroleum|shell|nayara|reliance bp|jio-?bp|filling station|cng)\b/i],
  ['bills', /\b(electricity|bescom|msedcl|tneb|tata power|adani (electricity|energy)|bses|torrent power|cesc|uppcl|water bill|jal board|gas bill|indane|hp gas|bharat gas|mahanagar gas|igl|airtel|jio\b|reliance jio|vodafone|\bvi\b|bsnl|act fibernet|hathway|tata ?play|dish ?tv|d2h|sun direct|broadband|recharge|postpaid|prepaid|bill ?desk|billdesk|bbps|municipal|property tax)\b/i],
  ['rent', /\b(rent|house rent|nobroker|nestaway|landlord|pg rent|hostel fee|maintenance charges|society maintenance|mygate)\b/i],
  ['entertainment', /\b(netflix|hotstar|jiohotstar|jiocinema|prime video|amazon prime|spotify|gaana|youtube|sony ?liv|zee5|bookmyshow|pvr|inox|cinepolis|district|steam|playstation|xbox|google play|app store|apple\.com\/bill|dream11|mpl)\b/i],
  ['health', /\b(pharma|pharmacy|medical|medicals|chemist|apollo|medplus|1mg|tata 1mg|pharmeasy|netmeds|hospital|clinic|diagnostic|lab|pathology|dr\.? |doctor|dental|practo|cult\.?fit|cultfit|gym|fitness)\b/i],
  ['education', /\b(school|college|university|tuition|coaching|academy|institute|byju|unacademy|udemy|coursera|vedantu|physicswallah|pw\b|exam fee|books?)\b/i],
  ['travel', /\b(irctc|indigo|air ?india|vistara|akasa|spicejet|makemytrip|goibibo|cleartrip|yatra|ixigo|easemytrip|oyo|airbnb|treebo|fabhotels|hotel|resort|booking\.com|agoda)\b/i],
  ['personal_care', /\b(salon|parlour|parlor|spa|barber|urban ?company|beauty|grooming)\b/i],
  ['emi', /\b(emi|loan|bajaj fin(ance|serv)?|home ?credit|tata capital|hdb financial|lending|kreditbee|moneyview|navi|cred ?emi|nbfc)\b/i],
  ['investment', /\b(zerodha|groww|upstox|angel ?one|kuvera|coin|paytm money|indmoney|smallcase|mutual fund|\bsip\b|\bmf\b|nps|ppf|sukanya|clearing corp|iccl|nsccl|bse ltd|stocks?|demat|fixed deposit|\bfd\b|\brd\b|recurring deposit|gold ?bees|digital gold|safegold|augmont)\b/i],
  ['insurance', /\b(insurance|lic\b|life insurance|policy ?bazaar|policybazaar|hdfc ergo|icici lombard|star health|max life|sbi life|tata aia|acko|digit insurance|premium)\b/i],
];

// Strong signals in the full SMS text that beat the merchant dictionary.
const TEXT_RULES_DEBIT: Rule[] = [
  ['cash_withdrawal', /\b(ATM|cash withdrawal|withdrawn at|cash wdl)\b/i],
  ['cc_bill', /\b(credit ?card (bill|payment|dues)|cc ?(bill|payment)|towards (your )?(credit )?card|cred club|cred\b.*bill|card bill)\b/i],
  ['fees', /\b(charges? (for|of)|annual fee|late (payment )?fee|penalty|gst on|service charge|sms charges|min(imum)? bal(ance)? charge|debit card fee|finance charges?|interest charged|over ?limit fee|cash advance fee|fuel surcharge|joining fee|renewal fee)\b/i],
  ['emi', /\b(EMI|loan (repayment|instal+ment)|NACH.*(loan|fin))\b/i],
  ['investment', /\b(SIP|mutual fund|NACH.*(MF|mutual)|ICCL|NSCCL|Clearing Corp)\b/i],
  ['insurance', /\b(insurance premium|LIC premium|policy premium)\b/i],
];
const TEXT_RULES_CREDIT: Rule[] = [
  ['salary', /\b(salary|sal\b|sal for|payroll|wages|stipend|SALARY CREDIT)\b/i],
  ['cc_bill', /\b(payment .{0,30}received .{0,40}(credit ?)?card|received towards your (credit )?card)\b/i],
  ['refund', /\b(refund|reversal|reversed|returned)\b/i],
  ['cashback', /\b(cashback|cash back|reward|scratch card|bonus points redeemed)\b/i],
  ['interest', /\b(interest|int\.? cr|int paid|dividend|div\b|FD maturity|maturity proceeds)\b/i],
];

const BUSINESS_WORDS = /\b(store|stores|mart|enterprises?|traders?|trading|agency|agencies|pvt|ltd|limited|llp|services|solutions|industries|company|co\b|corp|shop|centre|center|bazar|bazaar|merchant|qr merchant|online|retail|india|technologies|tech)\b/i;
const PERSONAL_UPI_HANDLES = /@(ok(axis|hdfcbank|icici|sbi)|ybl|ibl|axl|apl|yapl|upi|paytm|ptyes|ptaxis|pthdfc|ptsbi|axisbank|icici|sbi|hdfcbank|kotak|idfcbank|jupiteraxis|fam|freecharge|waaxis|wahdfcbank|naviaxis|superyes)\b/i;

function looksLikePerson(merchant?: string, vpa?: string): boolean {
  if (merchant && BUSINESS_WORDS.test(merchant)) return false;
  if (merchant && /^\+91 \d{10}$/.test(merchant)) return true;
  if (merchant && /^[A-Za-z]+(?: [A-Za-z.]+){1,3}$/.test(merchant) && merchant.length <= 30) return true; // "Rahul Kumar"
  if (vpa && PERSONAL_UPI_HANDLES.test(vpa) && /^[a-z]+[a-z.]*\d{0,4}@/i.test(vpa) && !BUSINESS_WORDS.test(vpa)) return true;
  if (vpa && /^\d{10}@/.test(vpa)) return true;
  return false;
}

/** Normalised key used to remember "this merchant = this category". */
export function merchantKey(p: Pick<ParsedSms, 'merchant' | 'vpa'>): string {
  const base = (p.vpa && !/qr merchant/i.test(p.merchant ?? '') ? p.vpa : p.merchant ?? p.vpa ?? '').toLowerCase();
  return base.replace(/[^a-z0-9@]/g, '');
}

export type UserRules = Record<string, CategoryId>;

export function categorize(p: ParsedSms, userRules: UserRules = {}): CategoryId {
  const key = merchantKey(p);
  if (key && userRules[key]) return userRules[key];

  const haystack = `${p.merchant ?? ''} ${p.vpa ?? ''}`;
  const text = p.raw;

  if (p.type === 'debit') {
    for (const [cat, re] of TEXT_RULES_DEBIT) if (re.test(text)) return cat;
    for (const [cat, re] of MERCHANT_RULES) if (re.test(haystack)) return cat;
    if (p.channel === 'ATM') return 'cash_withdrawal';
    if (looksLikePerson(p.merchant, p.vpa)) return 'transfer_out';
    // last try: dictionary on the whole SMS (catches "for ELECTRICITY BILL" etc.)
    for (const [cat, re] of MERCHANT_RULES) if (re.test(text.replace(/\b(HDFC|ICICI|SBI|Axis|Kotak) Bank\b/gi, ''))) return cat;
    return 'other_expense';
  }

  for (const [cat, re] of TEXT_RULES_CREDIT) if (re.test(text)) return cat;
  if (p.accountKind === 'credit_card') return 'refund'; // money back onto a card is almost always a refund
  if (looksLikePerson(p.merchant, p.vpa)) return 'transfer_in';
  if (p.channel === 'NEFT' || p.channel === 'RTGS') return 'other_income';
  return 'other_income';
}
