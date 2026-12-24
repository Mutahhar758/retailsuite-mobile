import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { Theme } from '../../constants/theme';
import { useAppStore } from '../../store/appStore';
import { useDebounce } from '../../hooks/useDebounce';
import { queryKeys } from '../../services/queryClient';
import { paymentService, PaymentDto } from '../../services/paymentService';
import { formatCurrency } from '../../utils/numberUtils';
import {
  EmptyState,
  ErrorState,
  FloatingActionButton,
  ScreenSearchBar,
} from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const PAGE_SIZE = 20;

const PaymentCard = React.memo<{
  item: PaymentDto;
  onPress: (voucherNo: string) => void;
}>(function PaymentCard({ item, onPress }) {
  return (
  <TouchableOpacity
    style={styles.card}
    activeOpacity={0.75}
    onPress={() => onPress(item.voucherNo)}
  >
    <View style={styles.cardHeader}>
      <View style={styles.voucherBadge}>
        <Text style={styles.voucherNo}>PV-{String(item.voucherNo).padStart(5, '0')}</Text>
      </View>
      <Text style={styles.date}>{dayjs(item.date).format('DD MMM YYYY')}</Text>
    </View>
    <View style={styles.cardBody}>
      <Text style={styles.narration} numberOfLines={1}>
        {item.narration || 'No narration'}
      </Text>
      <Text style={styles.amount}>{formatCurrency(item.amount)}</Text>
    </View>
    <View style={styles.cardFooter}>
      <View style={{ flex: 1 }}>
        <View style={styles.infoRow}>
          <Ionicons
            name="add-circle-outline"
            size={13}
            color={Theme.colors.textMuted}
            style={styles.infoIcon}
          />
          <Text style={styles.infoText} numberOfLines={1}>
            {item.createdBy || 'System'} · {dayjs(item.createdOn).format('DD-MMM-YYYY hh:mm A')}
          </Text>
        </View>
        {!!item.lastModifiedBy && (
          <View style={styles.infoRow}>
            <Ionicons
              name="create-outline"
              size={13}
              color={Theme.colors.textMuted}
              style={styles.infoIcon}
            />
            <Text style={styles.infoText} numberOfLines={1}>
              Edited: {item.lastModifiedBy} ·{' '}
              {dayjs(item.lastModifiedOn).format('DD-MMM-YYYY hh:mm A')}
            </Text>
          </View>
        )}
      </View>
      <Ionicons name="chevron-forward" size={16} color={Theme.colors.textMuted} />
    </View>
  </TouchableOpacity>
  );
});

export default function PaymentsListScreen() {
  const router = useRouter();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  const paymentsQuery = useInfiniteQuery({
    queryKey: queryKeys.lists.payments(tenantId),
    initialPageParam: 1,
    queryFn: ({ pageParam }) => paymentService.getList({ pageNumber: pageParam, pageSize: PAGE_SIZE }),
    getNextPageParam: (lastPage, allPages) =>
      allPages.length < (lastPage.totalPages || 0) ? allPages.length + 1 : undefined,
  });

  const payments = useMemo(() => {
    const pages = paymentsQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: PaymentDto[] = [];
    for (const p of pages) {
      for (const row of p.data || []) {
        if (!seen.has(row.voucherNo)) {
          seen.add(row.voucherNo);
          merged.push(row);
        }
      }
    }
    if (!debouncedSearch) return merged;
    return merged.filter(
      (p) =>
        p.voucherNo.toLowerCase().includes(debouncedSearch) ||
        (p.narration && p.narration.toLowerCase().includes(debouncedSearch)) ||
        (p.createdBy && p.createdBy.toLowerCase().includes(debouncedSearch))
    );
  }, [paymentsQuery.data, debouncedSearch]);

  const handleOpen = useCallback(
    (voucherNo: string) => router.push(`/payments/${voucherNo}`),
    [router]
  );

  const renderItem = useCallback(
    ({ item }: { item: PaymentDto }) => <PaymentCard item={item} onPress={handleOpen} />,
    [handleOpen]
  );

  const onEndReached = useCallback(() => {
    if (paymentsQuery.hasNextPage && !paymentsQuery.isFetchingNextPage) {
      paymentsQuery.fetchNextPage();
    }
  }, [paymentsQuery]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScreenSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search voucher # or narration..."
      />

      {paymentsQuery.isPending ? (
        <ListRowSkeleton count={7} />
      ) : paymentsQuery.isError && payments.length === 0 ? (
        <ErrorState
          message="Could not load payment vouchers."
          onRetry={() => paymentsQuery.refetch()}
        />
      ) : (
        <FlatList
          data={payments}
          keyExtractor={(item) => item.voucherNo}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          ListFooterComponent={
            paymentsQuery.isFetchingNextPage ? (
              <ActivityIndicator size="small" color={Theme.colors.primary} style={{ marginVertical: 16 }} />
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={paymentsQuery.isRefetching && !paymentsQuery.isFetchingNextPage}
              onRefresh={() => {
                paymentsQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="wallet-outline"
              title={debouncedSearch ? 'No matching payments' : 'No payments yet'}
              subtitle={
                debouncedSearch
                  ? 'Try another voucher # or narration.'
                  : 'Tap + below to create your first payment voucher.'
              }
            />
          }
        />
      )}

      <FloatingActionButton
        accessibilityLabel="Create new payment"
        onPress={() => router.push('/payments/new')}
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
    marginBottom: 8,
  },
  voucherBadge: {
    backgroundColor: Theme.colors.dangerSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.radii.xs,
  },
  voucherNo: {
    fontSize: 12,
    color: Theme.colors.dangerDark,
    fontWeight: '700',
  },
  date: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    fontWeight: '500',
  },
  cardBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
  },
  narration: {
    fontSize: 15,
    fontWeight: '500',
    color: Theme.colors.text,
    flex: 1,
  },
  amount: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.colors.danger,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    paddingTop: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  infoIcon: {
    marginRight: 4,
  },
  infoText: {
    fontSize: 11,
    color: Theme.colors.textMuted,
    flex: 1,
  },
});
