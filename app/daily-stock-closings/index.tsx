import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { Theme } from '../../constants/theme';
import { useAppStore } from '../../store/appStore';
import { useDebounce } from '../../hooks/useDebounce';
import { queryKeys } from '../../services/queryClient';
import {
  dailyStockClosingService,
  DailyStockClosingListItem,
} from '../../services/dailyStockClosingService';
import { formatCurrency } from '../../utils/numberUtils';
import {
  EmptyState,
  ErrorState,
  FloatingActionButton,
  ScreenSearchBar,
} from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const ClosingCard = React.memo<{
  item: DailyStockClosingListItem;
  onPress: (date: string) => void;
  onOpenVoucher: (route: string) => void;
}>(function ClosingCard({ item, onPress, onOpenVoucher }) {
  const formattedDate = dayjs(item.date).format('ddd, DD MMM YYYY');
  const createdLabel = dayjs(item.createdOn).format('DD-MMM-YYYY hh:mm A');

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.75}
      onPress={() => onPress(dayjs(item.date).format('YYYY-MM-DD'))}
    >
      <View style={styles.cardHeader}>
        <View style={styles.dateRow}>
          <View style={styles.dateIconWrap}>
            <Ionicons name="calendar-outline" size={15} color={Theme.colors.primary} />
          </View>
          <Text style={styles.dateTitle}>{formattedDate}</Text>
        </View>
        <View style={styles.voucherBadges}>
          {item.saleVoucherNo ? (
            <TouchableOpacity
              style={[styles.badge, { backgroundColor: Theme.colors.successSoft }]}
              onPress={() => onOpenVoucher(`/sales/${encodeURIComponent(item.saleVoucherNo!)}`)}
            >
              <Text style={[styles.badgeText, { color: Theme.colors.successDark }]}>
                SL-{String(item.saleVoucherNo).padStart(4, '0')}
              </Text>
            </TouchableOpacity>
          ) : null}
          {item.purchaseVoucherNo ? (
            <TouchableOpacity
              style={[styles.badge, { backgroundColor: Theme.colors.purpleSoft }]}
              onPress={() => onOpenVoucher(`/purchases/${encodeURIComponent(item.purchaseVoucherNo!)}`)}
            >
              <Text style={[styles.badgeText, { color: Theme.colors.purple }]}>
                PU-{String(item.purchaseVoucherNo).padStart(4, '0')}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.amountsRow}>
        <View style={styles.amountBox}>
          <Text style={styles.amountLabel}>Sale Total</Text>
          <Text style={[styles.amountValue, { color: Theme.colors.success }]}>
            {formatCurrency(item.saleAmount)}
          </Text>
        </View>
        <View style={styles.amountDivider} />
        <View style={styles.amountBox}>
          <Text style={styles.amountLabel}>Purchase Total</Text>
          <Text style={[styles.amountValue, { color: Theme.colors.purple }]}>
            {formatCurrency(item.purchaseAmount)}
          </Text>
        </View>
      </View>

      {item.remarks ? (
        <Text style={styles.remarks} numberOfLines={1}>
          {item.remarks}
        </Text>
      ) : null}

      <View style={styles.cardFooter}>
        <View style={styles.infoRow}>
          <Ionicons name="person-outline" size={12} color={Theme.colors.textMuted} />
          <Text style={styles.infoText} numberOfLines={1}>
            {item.createdBy || 'System'} · {createdLabel}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={Theme.colors.textMuted} />
      </View>
    </TouchableOpacity>
  );
});

export default function DailyStockClosingsListScreen() {
  const router = useRouter();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  const closingsQuery = useQuery<DailyStockClosingListItem[]>({
    queryKey: queryKeys.lists.dailyStockClosings(tenantId),
    queryFn: () => dailyStockClosingService.getList(),
  });

  const filteredClosings = useMemo(() => {
    const list = closingsQuery.data ?? [];
    if (!debouncedSearch) return list;
    return list.filter(
      (c) =>
        dayjs(c.date).format('DD MMM YYYY').toLowerCase().includes(debouncedSearch) ||
        c.date.toLowerCase().includes(debouncedSearch) ||
        (c.saleVoucherNo && c.saleVoucherNo.toLowerCase().includes(debouncedSearch)) ||
        (c.purchaseVoucherNo && c.purchaseVoucherNo.toLowerCase().includes(debouncedSearch)) ||
        (c.remarks && c.remarks.toLowerCase().includes(debouncedSearch))
    );
  }, [closingsQuery.data, debouncedSearch]);

  const handleOpen = useCallback(
    (dateStr: string) => router.push(`/daily-stock-closings/${dateStr}` as any),
    [router]
  );

  const handleOpenVoucher = useCallback(
    (route: string) => router.push(route as any),
    [router]
  );

  const renderItem = useCallback(
    ({ item }: { item: DailyStockClosingListItem }) => (
      <ClosingCard item={item} onPress={handleOpen} onOpenVoucher={handleOpenVoucher} />
    ),
    [handleOpen, handleOpenVoucher]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScreenSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search date, voucher #, or remarks..."
      />

      {closingsQuery.isPending ? (
        <ListRowSkeleton count={6} />
      ) : closingsQuery.isError && !closingsQuery.data ? (
        <ErrorState
          message="Could not load daily stock closings."
          onRetry={() => closingsQuery.refetch()}
        />
      ) : (
        <FlatList
          data={filteredClosings}
          keyExtractor={(item) => item.closingKey || item.date}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={closingsQuery.isRefetching && !closingsQuery.isPending}
              onRefresh={() => {
                closingsQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="clipboard-outline"
              title={debouncedSearch ? 'No matching closings' : 'No stock closings yet'}
              subtitle={
                debouncedSearch
                  ? 'Try searching another date or voucher number.'
                  : 'Tap + below to record today’s physical stock closing.'
              }
            />
          }
        />
      )}

      <FloatingActionButton
        accessibilityLabel="New daily stock closing"
        onPress={() => router.push('/daily-stock-closings/new' as any)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  listContainer: {
    padding: Theme.spacing.md,
    paddingBottom: 100,
  },
  card: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.md,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    ...Theme.shadows.xs,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  dateIconWrap: {
    width: 30,
    height: 30,
    borderRadius: Theme.radii.sm,
    backgroundColor: Theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  voucherBadges: {
    flexDirection: 'row',
    gap: 5,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Theme.radii.xs,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  amountsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceSubtle,
    borderRadius: Theme.radii.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
  },
  amountBox: {
    flex: 1,
  },
  amountDivider: {
    width: 1,
    height: 28,
    backgroundColor: Theme.colors.border,
    marginHorizontal: 12,
  },
  amountLabel: {
    fontSize: 11,
    color: Theme.colors.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  amountValue: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  remarks: {
    fontSize: 13,
    color: Theme.colors.textSecondary,
    marginTop: 8,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    marginTop: 10,
    paddingTop: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  infoText: {
    fontSize: 11,
    color: Theme.colors.textMuted,
    flex: 1,
  },
});
