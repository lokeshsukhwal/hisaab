// Hisaab design system — "Aurora": deep ink surfaces, a violet→teal signature gradient,
// mint for money in, coral for money out. Dark-first, with a matching light theme.
import { useColorScheme } from 'react-native';

const dark = {
  mode: 'dark' as 'dark' | 'light',
  bg: '#07080D',
  bg2: '#0C0E16',
  card: '#11131C',
  cardHi: '#181B27',
  glass: 'rgba(22,25,38,0.72)',
  stroke: 'rgba(255,255,255,0.07)',
  strokeHi: 'rgba(255,255,255,0.14)',
  text: '#F4F5FA',
  sub: '#9BA1B5',
  faint: '#5D6378',
  brand: '#8B7CFF',
  brand2: '#3DD6C6',
  brandInk: '#0B0718',
  brandSoft: 'rgba(139,124,255,0.16)',
  income: '#3EE08F',
  incomeSoft: 'rgba(62,224,143,0.14)',
  expense: '#FF6B81',
  expenseSoft: 'rgba(255,107,129,0.14)',
  warn: '#FFC15E',
  warnSoft: 'rgba(255,193,94,0.14)',
  track: 'rgba(255,255,255,0.07)',
  heroA: '#2A1B6B',
  heroB: '#5B3FD9',
  heroC: '#12857A',
  onHero: '#FFFFFF',
  onHeroSub: 'rgba(255,255,255,0.72)',
  shadow: '#000000',
};

const light: typeof dark = {
  mode: 'light',
  bg: '#F4F5FA',
  bg2: '#EDEEF6',
  card: '#FFFFFF',
  cardHi: '#F7F7FC',
  glass: 'rgba(255,255,255,0.78)',
  stroke: 'rgba(20,22,40,0.07)',
  strokeHi: 'rgba(20,22,40,0.14)',
  text: '#0E1022',
  sub: '#5E6480',
  faint: '#A2A7BD',
  brand: '#6A55F5',
  brand2: '#10B3A3',
  brandInk: '#FFFFFF',
  brandSoft: 'rgba(106,85,245,0.10)',
  income: '#0FA968',
  incomeSoft: 'rgba(15,169,104,0.10)',
  expense: '#E5485F',
  expenseSoft: 'rgba(229,72,95,0.10)',
  warn: '#C77A00',
  warnSoft: 'rgba(255,170,30,0.14)',
  track: 'rgba(20,22,40,0.06)',
  heroA: '#3A23A8',
  heroB: '#6A55F5',
  heroC: '#0E9C8F',
  onHero: '#FFFFFF',
  onHeroSub: 'rgba(255,255,255,0.78)',
  shadow: '#3B2E8C',
};

export type Palette = typeof dark;

export function useTheme(): Palette {
  return useColorScheme() === 'light' ? light : dark;
}

export const radius = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 };
export const space = (n: number) => n * 4;

export const font = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  heavy: 'PlusJakartaSans_800ExtraBold',
};

export const BANK_COLORS: Record<string, [string, string]> = {
  HDFC: ['#0B3D91', '#1E64C8'],
  ICICI: ['#8E1B1F', '#D9472B'],
  SBI: ['#1A4E9C', '#2BA3E0'],
  AXIS: ['#6B0F3A', '#B5245E'],
  KOTAK: ['#B3121B', '#E8434B'],
  PNB: ['#7A1027', '#C23B4E'],
  BOB: ['#C2410C', '#F97316'],
  CANARA: ['#075985', '#0EA5E9'],
  UNION: ['#B91C1C', '#EF4444'],
  IDFC: ['#7F1D1D', '#B91C1C'],
  YES: ['#0C4A6E', '#0284C7'],
  INDUSIND: ['#7C2D12', '#B45309'],
  FEDERAL: ['#B45309', '#F59E0B'],
  AMEX: ['#0F766E', '#14B8A6'],
  CASH: ['#3F6212', '#65A30D'],
  GOOGLEPAY: ['#1A73E8', '#34A853'],
  PHONEPE: ['#5F259F', '#8A4FD1'],
  PAYTM: ['#00295F', '#00B9F1'],
};
export const bankGradient = (code: string): [string, string] => BANK_COLORS[code] ?? ['#2A2F45', '#4A5175'];
