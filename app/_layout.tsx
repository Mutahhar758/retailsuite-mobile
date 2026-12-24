import { Stack, useRouter, useSegments, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Appearance } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClientProvider } from '@tanstack/react-query';
import 'react-native-reanimated';
import { useAuthStore } from '../store/authStore';
import { useAppStore } from '../store/appStore';
import { ToastProvider } from '../components/ui/ToastProvider';
import { queryClient } from '../services/queryClient';

SplashScreen.preventAutoHideAsync().catch(() => {});

export const unstable_settings = {
  initialRouteName: 'index',
};

export default function RootLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const authHydrated = useAuthStore((s) => s._hasHydrated);
  const appHydrated = useAppStore((s) => s._hasHydrated);
  const segments = useSegments();
  const router = useRouter();
  const navigationState = useRootNavigationState();

  const isHydrated = authHydrated && appHydrated;

  // Force native system elements (picker dialogs, alert dialogs) to light mode safely
  useEffect(() => {
    try {
      if (typeof Appearance.setColorScheme === 'function') {
        Appearance.setColorScheme('light');
      }
    } catch (e) {
      console.warn('Failed to set color scheme:', e);
    }
  }, []);

  // Wait for BOTH authStore and appStore hydration so X-Tenant-ID is populated before profile load
  useEffect(() => {
    if (isHydrated && isAuthenticated) {
      useAuthStore.getState().loadProfileAndPermissions();
    }
  }, [isHydrated, isAuthenticated]);

  const firstSegment = segments[0] as string | undefined;
  const inAuthGroup = firstSegment === '(auth)';
  const onIndexRoute = !firstSegment || firstSegment === 'index';

  useEffect(() => {
    if (!isHydrated) return;
    SplashScreen.hideAsync().catch(() => {});
  }, [isHydrated]);

  useEffect(() => {
    if (!navigationState?.key || !isHydrated) return;

    const timeout = setTimeout(() => {
      if (!isAuthenticated && !inAuthGroup) {
        router.replace('/(auth)/login');
      } else if (isAuthenticated && (inAuthGroup || onIndexRoute)) {
        router.replace('/(tabs)/dashboard');
      }
    }, 0);

    return () => clearTimeout(timeout);
  }, [isAuthenticated, isHydrated, inAuthGroup, onIndexRoute, navigationState?.key, router]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
            <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          </Stack>
          <StatusBar style="dark" />
        </ToastProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
