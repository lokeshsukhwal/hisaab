import { View } from 'react-native';

import type { Persona } from '@/engine';

import { Ionicons, PressableScale, T, haptic, type IconName } from './kit';
import { font, radius, useTheme } from './theme';

export const PERSONAS: { id: Persona; icon: IconName; label: string; color: string }[] = [
  { id: 'student', icon: 'school', label: 'Student', color: '#60A5FA' },
  { id: 'salaried', icon: 'briefcase', label: 'Salaried', color: '#A78BFA' },
  { id: 'business', icon: 'storefront', label: 'Business', color: '#F59E0B' },
  { id: 'farmer', icon: 'leaf', label: 'Farmer', color: '#4ADE80' },
  { id: 'homemaker', icon: 'home', label: 'Homemaker', color: '#F472B6' },
  { id: 'other', icon: 'sparkles', label: 'Other', color: '#2DD4BF' },
];

export function PersonaPicker({ value, onChange }: { value: Persona; onChange: (p: Persona) => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {PERSONAS.map((p) => {
        const on = p.id === value;
        return (
          <PressableScale
            key={p.id}
            onPress={() => { haptic('select'); onChange(p.id); }}
            haptics={false}
            style={{ width: '31%', flexGrow: 1, paddingVertical: 16, borderRadius: radius.md, alignItems: 'center', gap: 8, backgroundColor: on ? p.color + '22' : c.card, borderWidth: 1.5, borderColor: on ? p.color : c.stroke }}>
            <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: p.color + (on ? '40' : '1F'), alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={p.icon} size={20} color={p.color} />
            </View>
            <T v="small" color={c.text} style={{ fontFamily: font.bold }}>{p.label}</T>
          </PressableScale>
        );
      })}
    </View>
  );
}
