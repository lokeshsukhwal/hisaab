// Lightweight animated charts on react-native-svg (Android, iOS and web).
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';

import { T, compactINR } from './kit';
import { font, useTheme } from './theme';

/** 0 → 1 over `ms`, restarting whenever `key` changes. */
export function useProgress(key: unknown, ms = 900) {
  const [p, setP] = useState(0);
  useEffect(() => {
    setP(0);
    const t0 = Date.now();
    let raf = 0;
    const tick = () => {
      const x = Math.min(1, (Date.now() - t0) / ms);
      setP(1 - Math.pow(1 - x, 3));
      if (x < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, ms]);
  return p;
}

export function Donut({ slices, size = 180, thickness = 18, children, animKey }: { slices: { value: number; color: string }[]; size?: number; thickness?: number; children?: React.ReactNode; animKey?: unknown }) {
  const c = useTheme();
  const p = useProgress(animKey ?? slices.map((s) => s.value).join(','));
  const r = (size - thickness) / 2;
  const circ = 2 * Math.PI * r;
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const gap = slices.length > 1 ? 3 : 0;
  let acc = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.track} strokeWidth={thickness} fill="none" />
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          {slices.map((s, i) => {
            const len = Math.max(0, (s.value / total) * circ * p - gap);
            const off = -acc * p;
            acc += (s.value / total) * circ;
            return <Circle key={i} cx={size / 2} cy={size / 2} r={r} stroke={s.color} strokeWidth={thickness} fill="none" strokeDasharray={`${len} ${circ}`} strokeDashoffset={off} strokeLinecap="round" />;
          })}
        </G>
      </Svg>
      {children}
    </View>
  );
}

function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
  }
  return d;
}

/** Smooth area line — used on the gradient hero card. */
export function AreaLine({ values, width, height = 70, color = '#fff', fillFrom = 'rgba(255,255,255,0.35)', animKey }: { values: number[]; width: number; height?: number; color?: string; fillFrom?: string; animKey?: unknown }) {
  const p = useProgress(animKey ?? values.join(','), 1100);
  if (width <= 0 || values.length < 2) return <View style={{ height }} />;
  const max = Math.max(1, ...values);
  const n = values.length;
  const visible = Math.max(2, Math.ceil(n * p));
  const pts: [number, number][] = values.slice(0, visible).map((v, i) => [(i / (n - 1)) * width, height - 4 - (v / max) * (height - 10)]);
  const line = smoothPath(pts);
  const area = `${line} L ${pts[pts.length - 1][0]} ${height} L 0 ${height} Z`;
  const last = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      <Defs>
        <SvgGradient id="af" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={fillFrom} stopOpacity={1} />
          <Stop offset="1" stopColor={fillFrom} stopOpacity={0} />
        </SvgGradient>
      </Defs>
      <Path d={area} fill="url(#af)" />
      <Path d={line} stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Circle cx={last[0]} cy={last[1]} r={4.5} fill={color} />
      <Circle cx={last[0]} cy={last[1]} r={9} fill={color} opacity={0.25} />
    </Svg>
  );
}

/** Income vs spend bars per bucket, tap a bar to see its numbers. */
export function FlowBars({ buckets, height = 150, showIncome = true }: { buckets: { label: string; income: number; expense: number }[]; height?: number; showIncome?: boolean }) {
  const c = useTheme();
  const [sel, setSel] = useState<number | null>(null);
  const p = useProgress(buckets.map((b) => b.expense + b.income).join(','), 800);
  const many = buckets.length > 16;
  const max = Math.max(1, ...buckets.map((b) => Math.max(b.expense, showIncome && !many ? b.income : 0)));
  const chosen = sel !== null ? buckets[sel] : null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ height: 22 }}>
        {chosen ? (
          <T v="small" center>
            {chosen.label || `#${(sel ?? 0) + 1}`} · <T v="small" color={c.expense} style={{ fontFamily: font.bold }}>−{compactINR(chosen.expense)}</T>
            {showIncome && <T v="small" color={c.income} style={{ fontFamily: font.bold }}>  +{compactINR(chosen.income)}</T>}
          </T>
        ) : (
          <T v="small" center color={c.faint}>Tap a bar for details</T>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: many ? 2 : 6 }}>
        {buckets.map((b, i) => {
          const active = sel === i;
          return (
            <Pressable key={i} onPress={() => setSel(active ? null : i)} style={{ flex: 1, height, justifyContent: 'flex-end' }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: '100%', opacity: sel === null || active ? 1 : 0.35 }}>
                {showIncome && !many && <View style={{ flex: 1, height: Math.max(3, (b.income / max) * height * p), borderRadius: 4, backgroundColor: c.income }} />}
                <View style={{ flex: 1, height: Math.max(3, (b.expense / max) * height * p), borderRadius: 4, backgroundColor: b.expense ? c.expense : c.track }} />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: many ? 2 : 6 }}>
        {buckets.map((b, i) => (
          <View key={i} style={{ flex: 1, height: 16, alignItems: 'center', overflow: 'visible' }}>
            {!!b.label && <T v="caption" color={c.faint} style={{ position: 'absolute', width: 36, left: '50%', marginLeft: -18, textAlign: 'center' }}>{b.label}</T>}
          </View>
        ))}
      </View>
    </View>
  );
}
