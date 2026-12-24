import React from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Theme } from '../../constants/theme';

interface ScreenSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  rightSlot?: React.ReactNode;
}

export const ScreenSearchBar: React.FC<ScreenSearchBarProps> = React.memo(
  function ScreenSearchBar({ value, onChangeText, placeholder = 'Search...', style, rightSlot }) {
    return (
    <View style={[styles.searchContainer, style]}>
      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={18} color={Theme.colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder={placeholder}
          placeholderTextColor={Theme.colors.textMuted}
          value={value}
          onChangeText={onChangeText}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
        />
        {value.length > 0 && (
          <TouchableOpacity
            onPress={() => onChangeText('')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityLabel="Clear search"
          >
            <Ionicons name="close-circle" size={18} color={Theme.colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>
      {rightSlot}
    </View>
    );
  }
);

interface EmptyStateProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = React.memo(
  function EmptyState({ icon = 'folder-open-outline', title, subtitle, actionLabel, onAction }) {
    return (
    <View style={styles.stateBox}>
      <View style={styles.stateIconWrap}>
        <Ionicons name={icon} size={32} color={Theme.colors.textMuted} />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      {subtitle ? <Text style={styles.stateSubtitle}>{subtitle}</Text> : null}
      {actionLabel && onAction ? (
        <TouchableOpacity
          style={styles.stateActionBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            onAction();
          }}
        >
          <Text style={styles.stateActionText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
    );
  }
);

interface ErrorStateProps {
  message?: string;
  onRetry: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = React.memo(
  function ErrorState({
    message = 'Could not load data. Please check your connection and try again.',
    onRetry,
  }) {
    return (
    <View style={styles.stateBox}>
      <View style={[styles.stateIconWrap, styles.errorIconWrap]}>
        <Ionicons name="cloud-offline-outline" size={32} color={Theme.colors.danger} />
      </View>
      <Text style={styles.stateTitle}>Connection Error</Text>
      <Text style={styles.stateSubtitle}>{message}</Text>
      <TouchableOpacity
        style={styles.retryBtn}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          onRetry();
        }}
      >
        <Ionicons name="refresh" size={16} color={Theme.colors.white} />
        <Text style={styles.retryText}>Try Again</Text>
      </TouchableOpacity>
    </View>
    );
  }
);

interface FloatingActionButtonProps {
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export const FloatingActionButton: React.FC<FloatingActionButtonProps> = React.memo(
  function FloatingActionButton({ onPress, icon = 'add', accessibilityLabel = 'Create new', style }) {
    const insets = useSafeAreaInsets();
    const bottom = Math.max(insets.bottom + 18, Theme.spacing.lg);

    return (
      <TouchableOpacity
        style={[styles.fab, { bottom }, style]}
        activeOpacity={0.85}
        accessibilityLabel={accessibilityLabel}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          onPress();
        }}
      >
        <Ionicons name={icon} size={26} color={Theme.colors.white} />
      </TouchableOpacity>
    );
  }
);

const styles = StyleSheet.create({
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: 10,
    backgroundColor: Theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: Theme.layout.searchBarHeight,
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.radii.md,
    paddingHorizontal: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Theme.colors.text,
    paddingVertical: 0,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    paddingHorizontal: Theme.spacing.xl,
  },
  stateIconWrap: {
    width: 64,
    height: 64,
    borderRadius: Theme.radii.round,
    backgroundColor: Theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  errorIconWrap: {
    backgroundColor: Theme.colors.dangerSoft,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Theme.colors.text,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 14,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  stateActionBtn: {
    marginTop: 18,
    backgroundColor: Theme.colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: Theme.radii.md,
    minHeight: Theme.layout.minTouchTarget,
    justifyContent: 'center',
  },
  stateActionText: {
    color: Theme.colors.white,
    fontWeight: '600',
    fontSize: 14,
  },
  retryBtn: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: Theme.radii.md,
    minHeight: Theme.layout.minTouchTarget,
  },
  retryText: {
    color: Theme.colors.white,
    fontWeight: '600',
    fontSize: 14,
  },
  fab: {
    position: 'absolute',
    right: Theme.spacing.lg,
    width: Theme.layout.fabSize,
    height: Theme.layout.fabSize,
    borderRadius: Theme.radii.round,
    backgroundColor: Theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...Theme.shadows.lg,
  },
});
