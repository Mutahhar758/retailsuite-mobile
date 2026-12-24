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
import { purchaseService, PurchaseDto } from '../../services/purchaseService';
import { formatCurrency } from '../../utils/numberUtils';
import {
  EmptyState,
  ErrorState,
  FloatingActionButton,
  ScreenSearchBar,
} from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const PAGE_SIZE = 20;

const PurchaseCard = React.memo<{
  item: PurchaseDto;
  onOpen: (voucherNo: string) => void;
  onCopy: (voucherNo: string) => void;
}>(function PurchaseCard({ item, onOpen, onCopy }) {
  return (
  <TouchableOpacity
    style={styles.card}
    activeOpacity={0.75}
    onPress={() => onOpen(item.voucherNo)}
  >
    <View style={styles.cardHeader}>
      <View style={styles.voucherBadge}>
        <Text style={styles.voucherNo}>PU-{String(item.voucherNo).padStart(5, '0')}</Text>
      </View>
      <View style={styles.headerRight}>
        <Text style={styles.date}>{dayjs(item.date).format('DD MMM YYYY')}</Text>
        <TouchableOpacity
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          onPress={(e) => {
            e.stopPropagation?.();
            onCopy(item.voucherNo);
          }}
          accessibilityLabel="Duplicate purchase"
        >
          <Ionicons name="copy-outline" size={18} color={Theme.colors.primary} />
        </TouchableOpacity>
      </View>
    </View>
    <View style={styles.cardBody}>
      <Text style={styles.account} numberOfLines={1}>
        {item.account || 'Unknown Supplier'}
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

export default function PurchasesListScreen() {
  const router = useRouter();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  const purchasesQuery = useInfiniteQuery({
    queryKey: queryKeys.lists.purchases(tenantId),
    initialPageParam: 1,
    queryFn: ({ pageParam }) => purchaseService.getList({ pageNumber: pageParam, pageSize: PAGE_SIZE }),
    getNextPageParam: (lastPage, allPages) =>
      allPages.length < (lastPage.totalPages || 0) ? allPages.length + 1 : undefined,
  });

  const purchases = useMemo(() => {
    const pages = purchasesQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: PurchaseDto[] = [];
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
        (p.account && p.account.toLowerCase().includes(debouncedSearch)) ||
        (p.createdBy && p.createdBy.toLowerCase().includes(debouncedSearch))
    );
  }, [purchasesQuery.data, debouncedSearch]);

  const handleOpen = useCallback(
    (voucherNo: string) => router.push(`/purchases/${voucherNo}` as any),
    [router]
  );

  const handleCopy = useCallback(
    (voucherNo: string) =>
      router.push({
        pathname: '/purchases/[voucherNo]' as any,
        params: { voucherNo, mode: 'copy' },
      }),
    [router]
  );

  const renderItem = useCallback(
    ({ item }: { item: PurchaseDto }) => (
      <PurchaseCard item={item} onOpen={handleOpen} onCopy={handleCopy} />
    ),
    [handleOpen, handleCopy]
  );

  const onEndReached = useCallback(() => {
    if (purchasesQuery.hasNextPage && !purchasesQuery.isFetchingNextPage) {
      purchasesQuery.fetchNextPage();
    }
  }, [purchasesQuery]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScreenSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search by supplier or voucher #..."
      />

      {purchasesQuery.isPending ? (
        <ListRowSkeleton count={7} />
      ) : purchasesQuery.isError && purchases.length === 0 ? (
        <ErrorState
          message="Could not load purchase vouchers."
          onRetry={() => purchasesQuery.refetch()}
        />
      ) : (
        <FlatList
          data={purchases}
          keyExtractor={(item) => item.voucherNo}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={purchasesQuery.isRefetching && !purchasesQuery.isFetchingNextPage}
              onRefresh={() => {
                purchasesQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            purchasesQuery.isFetchingNextPage ? (
              <View style={{ paddingVertical: 16 }}>
                <ActivityIndicator size="small" color={Theme.colors.primary} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <EmptyState
              icon="cart-outline"
              title={debouncedSearch ? 'No matching purchases' : 'No purchases yet'}
              subtitle={
                debouncedSearch
                  ? 'Try another supplier name or voucher number.'
                  : 'Tap + below to create your first purchase voucher.'
              }
            />
          }
        />
      )}

      <FloatingActionButton
        accessibilityLabel="Create new purchase"
        onPress={() => router.push('/purchases/new' as any)}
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
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  voucherBadge: {
    backgroundColor: Theme.colors.purpleSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.radii.xs,
  },
  voucherNo: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.purple,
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
  account: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.colors.text,
    flex: 1,
  },
  amount: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.colors.purple,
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
