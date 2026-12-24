import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from '../../constants/theme';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  message: string;
  type?: ToastType;
  durationMs?: number;
}

interface ToastContextValue {
  show: (options: ToastOptions | string) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
  warning: (message: string) => void;
  hide: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_STYLES: Record<
  ToastType,
  { bg: string; border: string; icon: keyof typeof Ionicons.glyphMap; color: string }
> = {
  success: {
    bg: Theme.colors.successSoft,
    border: Theme.colors.success,
    icon: 'checkmark-circle',
    color: Theme.colors.successDark,
  },
  error: {
    bg: Theme.colors.dangerSoft,
    border: Theme.colors.danger,
    icon: 'alert-circle',
    color: Theme.colors.dangerDark,
  },
  warning: {
    bg: Theme.colors.warningSoft,
    border: Theme.colors.warning,
    icon: 'warning',
    color: Theme.colors.warningDark,
  },
  info: {
    bg: Theme.colors.primarySoft,
    border: Theme.colors.primary,
    icon: 'information-circle',
    color: Theme.colors.primaryDark,
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ id: number; message: string; type: ToastType } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const show = useCallback(
    (input: ToastOptions | string) => {
      const opts: ToastOptions = typeof input === 'string' ? { message: input } : input;
      const type: ToastType = opts.type ?? 'info';
      const durationMs = opts.durationMs ?? (type === 'error' ? 3500 : 2400);

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      if (type === 'success') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      } else if (type === 'error') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      } else {
        Haptics.selectionAsync().catch(() => {});
      }

      setToast({ id: Date.now(), message: opts.message, type });
      timerRef.current = setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, durationMs);
    },
    []
  );

  const value: ToastContextValue = {
    show,
    success: useCallback((message: string) => show({ message, type: 'success' }), [show]),
    error: useCallback((message: string) => show({ message, type: 'error' }), [show]),
    info: useCallback((message: string) => show({ message, type: 'info' }), [show]),
    warning: useCallback((message: string) => show({ message, type: 'warning' }), [show]),
    hide,
  };

  const config = toast ? TOAST_STYLES[toast.type] : null;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && config && (
        <View
          pointerEvents="box-none"
          style={[styles.container, { top: Math.max(insets.top + 8, 16) }]}
        >
          <Animated.View
            key={toast.id}
            entering={FadeInUp.duration(220)}
            exiting={FadeOutUp.duration(180)}
            style={[
              styles.toast,
              { backgroundColor: config.bg, borderColor: config.border },
            ]}
          >
            <Ionicons name={config.icon} size={20} color={config.color} />
            <Text style={[styles.message, { color: config.color }]} numberOfLines={3}>
              {toast.message}
            </Text>
            <TouchableOpacity
              onPress={hide}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Dismiss notification"
            >
              <Ionicons name="close" size={18} color={config.color} />
            </TouchableOpacity>
          </Animated.View>
        </View>
      )}
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: Theme.spacing.md,
    right: Theme.spacing.md,
    zIndex: 9999,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    maxWidth: 460,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Theme.radii.md,
    borderWidth: 1,
    ...Theme.shadows.md,
  },
  message: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
});
