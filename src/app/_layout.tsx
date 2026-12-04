import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts } from '@expo-google-fonts/plus-jakarta-sans';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { registerBackgroundSync } from '@/data/background';
import { LedgerProvider, useLedger } from '@/data/LedgerContext';
import { LockGate } from '@/ui/LockGate';
import { font, useTheme } from '@/ui/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Nav() {
  const c = useTheme();
  const { ready } = useLedger();
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  const header = {
    headerStyle: { backgroundColor: c.bg },
    headerTintColor: c.text,
    headerTitleStyle: { fontFamily: font.bold, fontSize: 17 },
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal' as const,
    contentStyle: { backgroundColor: c.bg },
  };
  return (
    <Stack screenOptions={{ ...header, animation: 'slide_from_right' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="welcome" options={{ headerShown: false, animation: 'fade' }} />
      <Stack.Screen name="setup" options={{ headerShown: false, animation: 'fade' }} />
      <Stack.Screen name="add" options={{ title: 'Add money', presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="txn/[id]" options={{ title: '' }} />
      <Stack.Screen name="accounts" options={{ title: 'Accounts & cards' }} />
      <Stack.Screen name="import" options={{ title: 'Import statement' }} />
      <Stack.Screen name="ios-setup" options={{ title: 'iPhone auto-tracking' }} />
      <Stack.Screen name="budgets" options={{ title: 'Monthly budgets' }} />
      <Stack.Screen name="cards" options={{ title: 'Credit cards' }} />
      <Stack.Screen name="wealth" options={{ title: 'Net worth & goals' }} />
      <Stack.Screen name="login-email" options={{ title: '' }} />
      <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
      <Stack.Screen name="backup-key" options={{ headerShown: false, animation: 'fade' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const c = useTheme();
  const [fontsLoaded, fontError] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  useEffect(() => { registerBackgroundSync(); }, []);
  if (!fontsLoaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <ThemeProvider value={c.mode === 'dark' ? { ...DarkTheme, colors: { ...DarkTheme.colors, background: c.bg, card: c.bg } } : { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: c.bg, card: c.bg } }}>
          <LedgerProvider>
            <StatusBar style={c.mode === 'dark' ? 'light' : 'dark'} />
            <LockGate>
              <Nav />
            </LockGate>
          </LedgerProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
