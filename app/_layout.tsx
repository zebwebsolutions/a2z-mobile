import { Stack, useSegments, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  ThemeProvider,
  DarkTheme,
  DefaultTheme,
} from '@react-navigation/native';
import { View, ActivityIndicator } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuthStore } from '@/src/store/auth.store';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const segments = useSegments();

  // Select primitives, not the store object, to avoid re-render loops
  const restore = useAuthStore((s) => s.restore);
  const token = useAuthStore((s) => s.token);
  const hydrated = useAuthStore((s) => s.hydrated);

  // ── Restore session exactly once ──────────────────────────────────────────
  const hasRestored = useRef(false);
  useEffect(() => {
    if (hasRestored.current) return;
    hasRestored.current = true;
    restore();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Auth redirect – only after hydration, and only when auth state changes ─
  useEffect(() => {
    if (!hydrated) return;

    const inAuthGroup = segments[0] === 'auth';

    if (!token && !inAuthGroup) {
      router.replace('/auth/login');
    } else if (token && inAuthGroup) {
      router.replace('/(tabs)/sales');
    }
  }, [token, hydrated]); // eslint-disable-line react-hooks/exhaustive-deps -- redirects intentionally react only to auth changes
                          //   segments change IS a consequence of the redirect,
                          //   not a new trigger for one.

  if (!hydrated) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: colorScheme === 'dark' ? '#000' : '#fff',
        }}
      >
        <ActivityIndicator
          size="large"
          color={colorScheme === 'dark' ? '#fff' : '#000'}
        />
      </View>
    );
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="auth/login" />
        <Stack.Screen
          name="modal"
          options={{
            presentation: 'fullScreenModal',
            animation: 'fade',
            gestureEnabled: false,
          }}
        />
        {/* products/[id] lives here, outside tabs, so the tab bar is hidden */}
        <Stack.Screen name="products/[id]" />
        <Stack.Screen name="products/new" />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
