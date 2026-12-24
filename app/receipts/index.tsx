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
import { receiptService, ReceiptDto } from '../../services/receiptService';
import { formatCurrency } from '../../utils/numberUtils';
import {
  EmptyState,
  ErrorState,
  FloatingActionButton,
  ScreenSearchBar,
} from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const PAGE_SIZE = 20;

const ReceiptCard = React.memo<{
  item: ReceiptDto;
  onPress: (voucherNo: string) => void;
}>(function ReceiptCard({ item, onPress }) {
  return (
  <TouchableOpacity
    style={styles.card}
    activeOpacity={0.75}
    onPress={() => onPress(item.voucherNo)}
  >
    <View style={styles.cardHeader}>
      <View style={styles.voucherBadge}>
        <Text style={styles.voucherNo}>RV-{String(item.voucherNo).padStart(5, '0')}</Text>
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

export default function ReceiptsListScreen() {
  const router = useRouter();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  const receiptsQuery = useInfiniteQuery({
    queryKey: queryKeys.lists.receipts(tenantId),
    initialPageParam: 1,
    queryFn: ({ pageParam }) => receiptService.getList({ pageNumber: pageParam, pageSize: PAGE_SIZE }),
    getNextPageParam: (lastPage, allPages) =>
      allPages.length < (lastPage.totalPages || 0) ? allPages.length + 1 : undefined,
  });

  const receipts = useMemo(() => {
    const pages = receiptsQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: ReceiptDto[] = [];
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
      (r) =>
        r.voucherNo.toLowerCase().includes(debouncedSearch) ||
        (r.narration && r.narration.toLowerCase().includes(debouncedSearch)) ||
        (r.createdBy && r.createdBy.toLowerCase().includes(debouncedSearch))
    );
  }, [receiptsQuery.data, debouncedSearch]);

  const handleOpen = useCallback(
    (voucherNo: string) => router.push(`/receipts/${voucherNo}`),
    [router]
  );

  const renderItem = useCallback(
    ({ item }: { item: ReceiptDto }) => <ReceiptCard item={item} onPress={handleOpen} />,
    [handleOpen]
  );

  const onEndReached = useCallback(() => {
    if (receiptsQuery.hasNextPage && !receiptsQuery.isFetchingNextPage) {
      receiptsQuery.fetchNextPage();
    }
  }, [receiptsQuery]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScreenSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search voucher # or narration..."
      />

      {receiptsQuery.isPending ? (
        <ListRowSkeleton count={7} />
      ) : receiptsQuery.isError && receipts.length === 0 ? (
        <ErrorState
          message="Could not load receipt vouchers."
          onRetry={() => receiptsQuery.refetch()}
        />
      ) : (
        <FlatList
          data={receipts}
          keyExtractor={(item) => item.voucherNo}
          renderItem={renderItem}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          ListFooterComponent={
            receiptsQuery.isFetchingNextPage ? (
              <ActivityIndicator style={{ marginVertical: 16 }} color={Theme.colors.primary} />
            ) : undefined
          }
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl
              refreshing={receiptsQuery.isRefetching && !receiptsQuery.isFetchingNextPage}
              onRefresh={() => {
                receiptsQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="document-text-outline"
              title={debouncedSearch ? 'No matching receipts' : 'No receipts yet'}
              subtitle={
                debouncedSearch
                  ? 'Try another voucher # or narration.'
                  : 'Tap + below to create your first receipt voucher.'
              }
            />
          }
        />
      )}

      <FloatingActionButton
        accessibilityLabel="Create new receipt"
        onPress={() => router.push('/receipts/new')}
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
    backgroundColor: Theme.colors.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.radii.xs,
  },
  voucherNo: {
    fontSize: 12,
    color: Theme.colors.successDark,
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
    color: Theme.colors.success,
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
