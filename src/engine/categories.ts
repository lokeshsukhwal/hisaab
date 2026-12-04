import type { CategoryId } from './types';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  emoji: string;
  color: string;
  /** Ionicons glyph name */
  icon: string;
  kind: 'expense' | 'income' | 'neutral';
  /** for the 50/30/20 check */
  bucket?: 'need' | 'want' | 'saving';
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 'groceries', label: 'Groceries', emoji: '🛒', color: '#22C55E', icon: 'cart', kind: 'expense', bucket: 'need' },
  { id: 'dairy', label: 'Dairy & Milk', emoji: '🥛', color: '#38BDF8', icon: 'water', kind: 'expense', bucket: 'need' },
  { id: 'food', label: 'Food & Dining', emoji: '🍔', color: '#FB923C', icon: 'fast-food', kind: 'expense', bucket: 'want' },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️', color: '#F472B6', icon: 'bag-handle', kind: 'expense', bucket: 'want' },
  { id: 'transport', label: 'Transport', emoji: '🚕', color: '#FACC15', icon: 'car', kind: 'expense', bucket: 'need' },
  { id: 'fuel', label: 'Fuel', emoji: '⛽', color: '#F59E0B', icon: 'speedometer', kind: 'expense', bucket: 'need' },
  { id: 'bills', label: 'Bills & Recharge', emoji: '💡', color: '#818CF8', icon: 'flash', kind: 'expense', bucket: 'need' },
  { id: 'rent', label: 'Rent', emoji: '🏠', color: '#A78BFA', icon: 'home', kind: 'expense', bucket: 'need' },
  { id: 'entertainment', label: 'Entertainment', emoji: '🎬', color: '#E879F9', icon: 'film', kind: 'expense', bucket: 'want' },
  { id: 'health', label: 'Health & Medical', emoji: '💊', color: '#F87171', icon: 'medkit', kind: 'expense', bucket: 'need' },
  { id: 'education', label: 'Education', emoji: '📚', color: '#60A5FA', icon: 'school', kind: 'expense', bucket: 'need' },
  { id: 'travel', label: 'Travel', emoji: '✈️', color: '#22D3EE', icon: 'airplane', kind: 'expense', bucket: 'want' },
  { id: 'personal_care', label: 'Personal Care', emoji: '💇', color: '#D946EF', icon: 'cut', kind: 'expense', bucket: 'want' },
  { id: 'emi', label: 'EMI & Loans', emoji: '🏦', color: '#94A3B8', icon: 'business', kind: 'expense', bucket: 'need' },
  { id: 'investment', label: 'Investments & SIP', emoji: '📈', color: '#34D399', icon: 'trending-up', kind: 'expense', bucket: 'saving' },
  { id: 'insurance', label: 'Insurance', emoji: '🛡️', color: '#2DD4BF', icon: 'shield-checkmark', kind: 'expense', bucket: 'need' },
  { id: 'cash_withdrawal', label: 'Cash (ATM)', emoji: '💵', color: '#A3E635', icon: 'cash', kind: 'expense', bucket: 'want' },
  { id: 'transfer_out', label: 'Paid to People', emoji: '👤', color: '#C4B5FD', icon: 'person', kind: 'expense', bucket: 'want' },
  { id: 'fees', label: 'Bank Fees & Charges', emoji: '🧾', color: '#FB7185', icon: 'receipt', kind: 'expense', bucket: 'need' },
  { id: 'other_expense', label: 'Other Spends', emoji: '📦', color: '#9CA3AF', icon: 'cube', kind: 'expense', bucket: 'want' },
  { id: 'cc_bill', label: 'Credit Card Bill', emoji: '💳', color: '#64748B', icon: 'card', kind: 'neutral' },
  { id: 'self_transfer', label: 'Own Account Transfer', emoji: '🔁', color: '#64748B', icon: 'swap-horizontal', kind: 'neutral' },
  { id: 'salary', label: 'Salary', emoji: '💼', color: '#4ADE80', icon: 'briefcase', kind: 'income' },
  { id: 'business', label: 'Business / Sales', emoji: '🏪', color: '#22C55E', icon: 'storefront', kind: 'income' },
  { id: 'refund', label: 'Refund', emoji: '↩️', color: '#38BDF8', icon: 'return-down-back', kind: 'income' },
  { id: 'cashback', label: 'Cashback & Rewards', emoji: '🎁', color: '#E879F9', icon: 'gift', kind: 'income' },
  { id: 'interest', label: 'Interest & Dividend', emoji: '🪙', color: '#FBBF24', icon: 'leaf', kind: 'income' },
  { id: 'transfer_in', label: 'Received from People', emoji: '🤝', color: '#5EEAD4', icon: 'people', kind: 'income' },
  { id: 'other_income', label: 'Other Income', emoji: '💰', color: '#A3E635', icon: 'wallet', kind: 'income' },
];

const BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, CategoryMeta>;
export const categoryMeta = (id: CategoryId): CategoryMeta => BY_ID[id] ?? BY_ID.other_expense;
export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c.kind === 'expense');
export const INCOME_CATEGORIES = CATEGORIES.filter((c) => c.kind === 'income');
