import React, { useEffect } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Theme } from '../../constants/theme';

interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export const Skeleton: React.FC<SkeletonProps> = React.memo(
  function Skeleton({ width = '100%', height = 16, borderRadius = Theme.radii.sm, style }) {
    const opacity = useSharedValue(0.45);

    useEffect(() => {
      opacity.value = withRepeat(
        withSequence(
          withTiming(0.9, { duration: 750 }),
          withTiming(0.45, { duration: 750 })
        ),
        -1,
        false
      );
    }, [opacity]);

    const animatedStyle = useAnimatedStyle(() => ({
      opacity: opacity.value,
    }));

    return (
      <Animated.View
        style={[
          styles.base,
          { width, height, borderRadius },
          animatedStyle,
          style,
        ]}
      />
    );
  }
);

export const CardSkeleton: React.FC<{ height?: number; style?: StyleProp<ViewStyle> }> = React.memo(
  function CardSkeleton({ height = 104, style }) {
    return (
      <View style={[styles.card, { minHeight: height }, style]}>
        <Skeleton width={36} height={36} borderRadius={Theme.radii.sm} />
        <Skeleton width="55%" height={12} style={{ marginTop: 12 }} />
        <Skeleton width="78%" height={20} style={{ marginTop: 8 }} />
      </View>
    );
  }
);

export const ListRowSkeleton: React.FC<{ count?: number }> = React.memo(function ListRowSkeleton({
  count = 6,
}) {
  return (
    <View style={styles.listWrap}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.rowCard}>
          <Skeleton width={44} height={44} borderRadius={Theme.radii.md} />
          <View style={styles.rowBody}>
            <Skeleton width="65%" height={14} />
            <Skeleton width="42%" height={12} style={{ marginTop: 8 }} />
          </View>
          <View style={styles.rowRight}>
            <Skeleton width={68} height={14} />
            <Skeleton width={44} height={11} style={{ marginTop: 8 }} />
          </View>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  base: {
    backgroundColor: Theme.colors.border,
  },
  card: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    ...Theme.shadows.xs,
  },
  listWrap: {
    padding: Theme.spacing.md,
    gap: 10,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.md,
    padding: Theme.spacing.md,
    gap: 12,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
  },
  rowBody: {
    flex: 1,
  },
  rowRight: {
    alignItems: 'flex-end',
  },
});
