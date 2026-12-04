import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, Tabs, router } from 'expo-router';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLedger } from '@/data/LedgerContext';
import { Ionicons, T, haptic, type IconName } from '@/ui/kit';
import { font, useTheme } from '@/ui/theme';

const TABS: Record<string, { label: string; icon: IconName; iconOn: IconName }> = {
  index: { label: 'Home', icon: 'home-outline', iconOn: 'home' },
  transactions: { label: 'Activity', icon: 'receipt-outline', iconOn: 'receipt' },
  ask: { label: 'Ask', icon: 'sparkles', iconOn: 'sparkles' },
  reports: { label: 'Reports', icon: 'pie-chart-outline', iconOn: 'pie-chart' },
  settings: { label: 'Me', icon: 'person-circle-outline', iconOn: 'person-circle' },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function TabBar({ state, navigation }: any) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: Math.max(insets.bottom, 12), paddingHorizontal: 16, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 520, height: 66, borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: c.strokeHi, backgroundColor: Platform.OS === 'ios' ? 'transparent' : c.card, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 16 }}>
        {Platform.OS === 'ios' && <BlurView intensity={60} tint={c.mode === 'dark' ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'} style={StyleSheet.absoluteFill} />}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
          {state.routes.map((route: { key: string; name: string }, i: number) => {
            const meta = TABS[route.name];
            if (!meta) return null;
            const focused = state.index === i;
            const onPress = () => {
              haptic('select');
              if (focused) return;
              if (navigation?.navigate) navigation.navigate(route.name);
              else router.navigate(route.name === 'index' ? '/' : (`/${route.name}` as never));
            };
            if (route.name === 'ask') {
              return (
                <Pressable key={route.key} onPress={onPress} style={{ flex: 1, alignItems: 'center' }}>
                  <LinearGradient colors={['#9D8CFF', '#6A4CF0', '#18B7A8']} locations={[0, 0.6, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 50, height: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center', transform: [{ scale: focused ? 1.06 : 1 }] }}>
                    <Ionicons name="sparkles" size={22} color="#fff" />
                  </LinearGradient>
                </Pressable>
              );
            }
            return (
              <Pressable key={route.key} onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
                <Ionicons name={focused ? meta.iconOn : meta.icon} size={22} color={focused ? c.brand : c.faint} />
                <T v="caption" color={focused ? c.text : c.faint} style={{ fontFamily: focused ? font.bold : font.semibold, fontSize: 10.5 }}>{meta.label}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const c = useTheme();
  const { ready, state } = useLedger();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.brand} />
      </View>
    );
  }
  if (!state.profile) return <Redirect href="/welcome" />;
  if (!state.onboarded) return <Redirect href="/setup" />;
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, animation: 'fade' }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="transactions" />
      <Tabs.Screen name="ask" />
      <Tabs.Screen name="reports" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
