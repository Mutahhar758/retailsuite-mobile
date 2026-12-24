import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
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
import { purchaseReturnService, PurchaseReturn } from '../../services/purchaseReturnService';
import { formatCurrency } from '../../utils/numberUtils';
import {
  EmptyState,
  ErrorState,
  FloatingActionButton,
  ScreenSearchBar,
} from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const PAGE_SIZE = 20;

const PurchaseReturnCard = React.memo<{
  item: PurchaseReturn;
  onPress: (voucherNo: string) => void;
}>(function PurchaseReturnCard({ item, onPress }) {
  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.75}
      onPress={() => onPress(item.voucherNo)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.voucherBadge}>
          <Text style={styles.voucherNo}>PR-{String(item.voucherNo).padStart(5, '0')}</Text>
        </View>
        <Text style={styles.date}>{dayjs(item.date).format('DD MMM YYYY')}</Text>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.account} numberOfLines={1}>
          {item.account || 'Supplier'}
        </Text>
        {item.amount != null && (
          <Text style={styles.amount}>{formatCurrency(item.amount)}</Text>
        )}
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.infoText} numberOfLines={1}>
          {item.createdBy || 'System'} · {dayjs(item.createdOn).format('DD-MMM-YYYY hh:mm A')}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={Theme.colors.textMuted} />
      </View>
    </TouchableOpacity>
  );
});

export default function PurchaseReturnsListScreen() {
  const router = useRouter();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  const returnsQuery = useInfiniteQuery({
    queryKey: queryKeys.lists.purchaseReturns(tenantId),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      purchaseReturnService.getList({ pageNumber: pageParam, pageSize: PAGE_SIZE }),
    getNextPageParam: (lastPage, allPages) =>
      allPages.length < (lastPage.totalPages || 0) ? allPages.length + 1 : undefined,
  });

  const rows = useMemo(() => {
    const pages = returnsQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: PurchaseReturn[] = [];
    for (const p of pages) {
      for (const r of p.data || []) {
        if (!seen.has(r.voucherNo)) {
          seen.add(r.voucherNo);
          merged.push(r);
        }
      }
    }
    if (!debouncedSearch) return merged;
    return merged.filter(
      (r) =>
        r.voucherNo.toLowerCase().includes(debouncedSearch) ||
        (r.account && r.account.toLowerCase().includes(debouncedSearch))
    );
  }, [returnsQuery.data, debouncedSearch]);

  const handleOpen = useCallback(
    (voucherNo: string) => router.push(`/purchase-returns/${voucherNo}` as any),
    [router]
  );

  const renderItem = useCallback(
    ({ item }: { item: PurchaseReturn }) => (
      <PurchaseReturnCard item={item} onPress={handleOpen} />
    ),
    [handleOpen]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScreenSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search supplier or voucher #..."
      />

      {returnsQuery.isPending ? (
        <ListRowSkeleton count={6} />
      ) : returnsQuery.isError && rows.length === 0 ? (
        <ErrorState
          message="Could not load purchase returns."
          onRetry={() => returnsQuery.refetch()}
        />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.voucherNo}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          onEndReached={() => {
            if (returnsQuery.hasNextPage && !returnsQuery.isFetchingNextPage) {
              returnsQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            returnsQuery.isFetchingNextPage ? (
              <ActivityIndicator style={{ marginVertical: 16 }} color={Theme.colors.primary} />
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={returnsQuery.isRefetching && !returnsQuery.isFetchingNextPage}
              onRefresh={() => {
                returnsQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="return-up-back-outline"
              title="No purchase returns found"
              subtitle="Tap + below to record a supplier purchase return."
            />
          }
        />
      )}

      <FloatingActionButton
        accessibilityLabel="Create new purchase return"
        onPress={() => router.push('/purchase-returns/new' as any)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Theme.colors.background },
  listContainer: { padding: Theme.spacing.md, paddingBottom: 100 },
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
    backgroundColor: Theme.colors.purpleSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.radii.xs,
  },
  voucherNo: { fontSize: 12, fontWeight: '700', color: Theme.colors.purple },
  date: { fontSize: 12, color: Theme.colors.textSecondary, fontWeight: '500' },
  cardBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
  },
  account: { fontSize: 15, fontWeight: '600', color: Theme.colors.text, flex: 1 },
  amount: { fontSize: 16, fontWeight: '700', color: Theme.colors.purple },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    paddingTop: 8,
  },
  infoText: { fontSize: 11, color: Theme.colors.textMuted, flex: 1 },
});
