// Hisaab UI kit: typography, surfaces, buttons and rows, with spring motion and haptics.
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLedger } from '@/data/LedgerContext';
import { categoryMeta, type CategoryId, type Transaction } from '@/engine';

import { font, radius, space, useTheme } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export { Ionicons };

export const haptic = (kind: 'light' | 'medium' | 'success' | 'select' = 'light') => {
  if (Platform.OS === 'web') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else if (kind === 'select') Haptics.selectionAsync().catch(() => {});
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

// ---------- typography ----------
type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodyB' | 'sub' | 'small' | 'caption' | 'label';
const V: Record<Variant, TextStyle> = {
  display: { fontFamily: font.heavy, fontSize: 40, letterSpacing: -1.4, lineHeight: 46 },
  h1: { fontFamily: font.heavy, fontSize: 28, letterSpacing: -0.8, lineHeight: 34 },
  h2: { fontFamily: font.bold, fontSize: 21, letterSpacing: -0.4, lineHeight: 27 },
  h3: { fontFamily: font.bold, fontSize: 16, letterSpacing: -0.2, lineHeight: 21 },
  body: { fontFamily: font.medium, fontSize: 15, lineHeight: 21 },
  bodyB: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21 },
  sub: { fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: font.medium, fontSize: 12.5, lineHeight: 17 },
  caption: { fontFamily: font.semibold, fontSize: 11, lineHeight: 14 },
  label: { fontFamily: font.bold, fontSize: 11.5, letterSpacing: 0.6, lineHeight: 15 },
};

export function T({ v = 'body', color, style, children, numberOfLines, center }: { v?: Variant; color?: string; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number; center?: boolean }) {
  const c = useTheme();
  const muted = v === 'sub' || v === 'small' || v === 'caption' || v === 'label';
  return (
    <Text numberOfLines={numberOfLines} style={[V[v], { color: color ?? (muted ? c.sub : c.text), fontVariant: ['tabular-nums'] }, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

// ---------- money ----------
export const formatINR = (n: number, decimals = false) => {
  const abs = Math.abs(n);
  const s = abs.toLocaleString('en-IN', { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 });
  return `${n < 0 ? '−' : ''}₹${s}`;
};
export const compactINR = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e7) return `₹${(n / 1e7).toFixed(a >= 1e8 ? 0 : 1)}Cr`;
  if (a >= 1e5) return `₹${(n / 1e5).toFixed(a >= 1e6 ? 0 : 1)}L`;
  if (a >= 1e3) return `₹${(n / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`;
  return `₹${Math.round(n)}`;
};

export function useMoney() {
  const { state } = useLedger();
  return (n: number, decimals = false) => (state.hideAmounts ? '₹ • • • •' : formatINR(n, decimals));
}

/** Rolls the number up to its new value — the "premium counter" effect. */
export function AnimatedMoney({ value, v = 'display', color, style, prefix = '' }: { value: number; v?: Variant; color?: string; style?: StyleProp<TextStyle>; prefix?: string }) {
  const money = useMoney();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    const t0 = Date.now();
    const dur = 650;
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(start + (value - start) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <T v={v} color={color} style={style}>{prefix}{money(shown)}</T>;
}

// ---------- surfaces ----------
export function Screen({ children, scroll = true, padTop = true, glow = padTop, bottomPad = 120 }: { children: ReactNode; scroll?: boolean; padTop?: boolean; glow?: boolean; bottomPad?: number }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const content: ViewStyle = { paddingHorizontal: space(5), paddingTop: padTop ? insets.top + space(3) : space(3), paddingBottom: bottomPad, gap: space(4), maxWidth: 760, width: '100%', alignSelf: 'center' };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {glow && <Glow />}
      {scroll ? (
        <ScrollView contentContainerStyle={content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[content, { flex: 1 }]}>{children}</View>
      )}
    </View>
  );
}

/** Soft aurora light at the top of every screen. */
export function Glow() {
  const c = useTheme();
  const dark = c.mode === 'dark';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[dark ? 'rgba(110,86,255,0.20)' : 'rgba(106,85,245,0.09)', dark ? 'rgba(110,86,255,0.06)' : 'rgba(106,85,245,0.03)', 'rgba(110,86,255,0)']} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 520 }} />
    </View>
  );
}

export function Card({ children, style, onPress, glass, pad = 4 }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; glass?: boolean; pad?: number }) {
  const c = useTheme();
  const base: ViewStyle = { backgroundColor: glass ? c.glass : c.card, borderRadius: radius.lg, padding: space(pad), borderWidth: 1, borderColor: c.stroke, overflow: 'hidden' };
  const inner = glass && Platform.OS === 'ios' ? (
    <>
      <BlurView intensity={30} tint={c.mode === 'dark' ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      {children}
    </>
  ) : children;
  if (onPress) return <PressableScale onPress={onPress} style={[base, style]}>{inner}</PressableScale>;
  return <View style={[base, style]}>{inner}</View>;
}

const APressable = Animated.createAnimatedComponent(Pressable);

export function PressableScale({ children, onPress, style, disabled, haptics = true, scaleTo = 0.97, onLongPress }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; disabled?: boolean; haptics?: boolean; scaleTo?: number; onLongPress?: () => void }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APressable
      disabled={disabled}
      onPress={() => { if (haptics) haptic('light'); onPress?.(); }}
      onLongPress={onLongPress}
      onPressIn={() => { s.value = withSpring(scaleTo, { damping: 20, stiffness: 400 }); }}
      onPressOut={() => { s.value = withSpring(1, { damping: 14, stiffness: 300 }); }}
      style={[style, a, disabled && { opacity: 0.45 }]}>
      {children}
    </APressable>
  );
}

/** Staggered entrance for lists and sections. */
export function Reveal({ children, i = 0, style }: { children: ReactNode; i?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 12) * 55).duration(420).springify().damping(18)} style={style}>
      {children}
    </Animated.View>
  );
}

export function Row({ children, style, gap = 10, between }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number; between?: boolean }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, between && { justifyContent: 'space-between' }, style]}>{children}</View>;
}

export function Section({ title, action, onAction, children, i = 0 }: { title: string; action?: string; onAction?: () => void; children: ReactNode; i?: number }) {
  const c = useTheme();
  return (
    <Reveal i={i} style={{ gap: space(3) }}>
      <Row between>
        <T v="h3">{title}</T>
        {action && (
          <Pressable onPress={onAction} hitSlop={10}>
            <T v="small" color={c.brand} style={{ fontFamily: font.bold }}>{action}</T>
          </Pressable>
        )}
      </Row>
      {children}
    </Reveal>
  );
}

// ---------- buttons ----------
export function Button({ title, onPress, kind = 'primary', icon, disabled, style, loading }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'light'; icon?: IconName; disabled?: boolean; style?: StyleProp<ViewStyle>; loading?: boolean }) {
  const c = useTheme();
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? c.expense : kind === 'light' ? '#0B0B12' : c.text;
  const body = (
    <Row gap={8} style={{ justifyContent: 'center', paddingVertical: 15, paddingHorizontal: 20 }}>
      {icon && <Ionicons name={icon} size={19} color={fg} />}
      <T v="bodyB" color={fg} style={{ fontFamily: font.bold }}>{loading ? 'Please wait…' : title}</T>
    </Row>
  );
  const shell: ViewStyle = { borderRadius: radius.md, overflow: 'hidden' };
  return (
    <PressableScale onPress={onPress} disabled={disabled || loading} style={[shell, style]}>
      {kind === 'primary' ? (
        <LinearGradient colors={[c.brand, c.mode === 'dark' ? '#5B47E6' : '#5440E0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>{body}</LinearGradient>
      ) : (
        <View style={{ backgroundColor: kind === 'danger' ? c.expenseSoft : kind === 'light' ? '#FFFFFF' : kind === 'secondary' ? c.cardHi : 'transparent', borderWidth: kind === 'ghost' ? 1 : 0, borderColor: c.strokeHi, borderRadius: radius.md }}>{body}</View>
      )}
    </PressableScale>
  );
}

export function IconButton({ icon, onPress, size = 40, tint, bg }: { icon: IconName; onPress: () => void; size?: number; tint?: string; bg?: string }) {
  const c = useTheme();
  return (
    <PressableScale onPress={onPress} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg ?? c.card, borderWidth: 1, borderColor: c.stroke, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.48} color={tint ?? c.text} />
    </PressableScale>
  );
}

export function Chip({ label, active, onPress, icon, color }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName; color?: string }) {
  const c = useTheme();
  const col = color ?? c.brand;
  return (
    <PressableScale onPress={() => { haptic('select'); onPress?.(); }} haptics={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: active ? col : c.card, borderWidth: 1, borderColor: active ? col : c.stroke }}>
      {icon && <Ionicons name={icon} size={14} color={active ? '#fff' : c.sub} />}
      <T v="small" color={active ? '#fff' : c.text} style={{ fontFamily: font.semibold }}>{label}</T>
    </PressableScale>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2, paddingRight: 20 }} style={{ marginHorizontal: -20, paddingLeft: 20 }}>
      {children}
    </ScrollView>
  );
}

// ---------- segmented control with sliding pill ----------
export function Segmented<K extends string>({ options, value, onChange }: { options: { id: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const c = useTheme();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.id === value));
  const x = useSharedValue(0);
  const seg = w / options.length;
  useEffect(() => { x.value = withSpring(idx * seg, { damping: 18, stiffness: 220 }); }, [idx, seg, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width - 8)} style={{ flexDirection: 'row', backgroundColor: c.card, borderRadius: radius.pill, padding: 4, borderWidth: 1, borderColor: c.stroke }}>
      {w > 0 && (
        <Animated.View style={[{ position: 'absolute', top: 4, left: 4, bottom: 4, width: seg, borderRadius: radius.pill, overflow: 'hidden' }, pill]}>
          <LinearGradient colors={[c.brand, c.mode === 'dark' ? '#5B47E6' : '#5440E0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
        </Animated.View>
      )}
      {options.map((o) => (
        <Pressable key={o.id} onPress={() => { haptic('select'); onChange(o.id); }} style={{ flex: 1, paddingVertical: 9, alignItems: 'center' }}>
          <T v="small" color={o.id === value ? '#fff' : c.sub} style={{ fontFamily: font.bold }}>{o.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

// ---------- progress ----------
export function Progress({ value, max, color, height = 8, track }: { value: number; max: number; color: string; height?: number; track?: string }) {
  const c = useTheme();
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const w = useSharedValue(0);
  useEffect(() => { w.value = withTiming(pct, { duration: 700 }); }, [pct, w]);
  const a = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ height, backgroundColor: track ?? c.track, borderRadius: height, overflow: 'hidden' }}>
      <Animated.View style={[{ height, backgroundColor: color, borderRadius: height }, a]} />
    </View>
  );
}

// ---------- category glyph ----------
export function CategoryIcon({ id, size = 42 }: { id: CategoryId; size?: number }) {
  const m = categoryMeta(id);
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: m.color + '24', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: m.color + '30' }}>
      <Ionicons name={m.icon as IconName} size={size * 0.46} color={m.color} />
    </View>
  );
}

export const fmtDate = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export function shortAccount(t: Pick<Transaction, 'bank' | 'accountLast4' | 'accountKind'>) {
  const short = t.bank === 'State Bank of India' ? 'SBI' : t.bank.replace(/ Mahindra Bank$| Bank$/, '');
  const kind = t.accountKind === 'credit_card' ? ' Card' : '';
  return `${short}${kind}${t.accountLast4 ? ' ••' + t.accountLast4 : ''}`;
}

export function TxnRow({ t, onPress, showDate = true }: { t: Transaction; onPress?: () => void; showDate?: boolean }) {
  const c = useTheme();
  const money = useMoney();
  const m = categoryMeta(t.category);
  const neutral = m.kind === 'neutral';
  return (
    <PressableScale onPress={onPress} scaleTo={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }}>
      <CategoryIcon id={t.category} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="bodyB" numberOfLines={1}>{t.merchant || m.label}</T>
        <T v="small" numberOfLines={1}>{m.label} · {shortAccount(t)}{t.viaApp ? ` · ${t.viaApp}` : ''}</T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <T v="bodyB" color={neutral ? c.sub : t.type === 'credit' ? c.income : c.text} style={{ fontFamily: font.bold }}>
          {t.type === 'credit' ? '+' : '−'}{money(t.amount).replace('−', '')}
        </T>
        {showDate && <T v="caption" color={c.faint}>{fmtDate(t.date)}, {fmtTime(t.date)}</T>}
      </View>
    </PressableScale>
  );
}

export function Divider({ inset = 54 }: { inset?: number }) {
  const c = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.strokeHi, marginLeft: inset }} />;
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  const c = useTheme();
  return (
    <Card style={{ alignItems: 'center', gap: 10, paddingVertical: space(10) }}>
      <View style={{ width: 64, height: 64, borderRadius: 22, backgroundColor: c.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={30} color={c.brand} />
      </View>
      <T v="h3" center>{title}</T>
      <T v="sub" center style={{ maxWidth: 300 }}>{body}</T>
      {action}
    </Card>
  );
}

export function Pill({ label, color, bg, icon }: { label: string; color: string; bg: string; icon?: IconName }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: bg, alignSelf: 'flex-start' }}>
      {icon && <Ionicons name={icon} size={12} color={color} />}
      <T v="caption" color={color}>{label}</T>
    </View>
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const c = useTheme();
  const x = useSharedValue(value ? 1 : 0);
  useEffect(() => { x.value = withSpring(value ? 1 : 0, { damping: 16, stiffness: 260 }); }, [value, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 20 }] }));
  return (
    <Pressable onPress={() => { haptic('select'); onChange(!value); }} hitSlop={8}>
      <View style={{ width: 48, height: 28, borderRadius: 14, padding: 3, backgroundColor: value ? c.brand : c.track, borderWidth: 1, borderColor: c.stroke }}>
        <Animated.View style={[{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' }, knob]} />
      </View>
    </Pressable>
  );
}
