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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import dayjs from 'dayjs';
import { Theme } from '../../constants/theme';
import { saleSupplyService, SaleSupply } from '../../services/saleSupplyService';
import { useAppStore } from '../../store/appStore';
import { useDebounce } from '../../hooks/useDebounce';
import { queryKeys } from '../../services/queryClient';
import { EmptyState, ErrorState, ScreenSearchBar } from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const PAGE_SIZE = 20;

const SaleSupplyCard = React.memo<{
  item: SaleSupply;
  onOpen: (voucherNo: string) => void;
  onCopy: (voucherNo: string) => void;
}>(function SaleSupplyCard({ item, onOpen, onCopy }) {
  return (
  <TouchableOpacity
    style={styles.card}
    activeOpacity={0.75}
    onPress={() => onOpen(item.voucherNo)}
  >
    <View style={styles.cardHeader}>
      <View style={styles.voucherBadge}>
        <Text style={styles.voucherNo}>SP-{String(item.voucherNo).padStart(5, '0')}</Text>
      </View>
      <View style={styles.headerRight}>
        <Text style={styles.date}>{dayjs(item.date).format('DD MMM YYYY')}</Text>
        <TouchableOpacity
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          onPress={(e) => {
            e.stopPropagation?.();
            onCopy(item.voucherNo);
          }}
          accessibilityLabel="Duplicate sale supply"
        >
          <Ionicons name="copy-outline" size={18} color={Theme.colors.primary} />
        </TouchableOpacity>
      </View>
    </View>

    <View style={styles.cardBody}>
      <Text style={styles.title} numberOfLines={1}>
        {item.item || 'Unknown Item'}
      </Text>
      {!!item.supplyOrderTitle && (
        <View style={styles.profileBadge}>
          <Ionicons
            name="document-text-outline"
            size={12}
            color={Theme.colors.info}
            style={{ marginRight: 4 }}
          />
          <Text style={styles.profileText} numberOfLines={1}>
            {item.supplyOrderTitle}
          </Text>
        </View>
      )}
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

export default function SaleSuppliesListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const isWandaFeature = useAppStore((s) => {
    const org = s.licenses.find((l) => l.tenantIdentifier === s.currentTenantIdentifier);
    return Boolean(org?.hasVariablePackFeature);
  });

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  const suppliesQuery = useInfiniteQuery({
    queryKey: queryKeys.lists.saleSupplies(tenantId),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      saleSupplyService.getList({ pageNumber: pageParam, pageSize: PAGE_SIZE }),
    getNextPageParam: (lastPage, allPages) =>
      allPages.length < (lastPage.totalPages || 0) ? allPages.length + 1 : undefined,
  });

  const supplies = useMemo(() => {
    const pages = suppliesQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: SaleSupply[] = [];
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
      (s) =>
        s.voucherNo.toLowerCase().includes(debouncedSearch) ||
        (s.item && s.item.toLowerCase().includes(debouncedSearch)) ||
        (s.supplyOrderTitle && s.supplyOrderTitle.toLowerCase().includes(debouncedSearch))
    );
  }, [suppliesQuery.data, debouncedSearch]);

  const handleOpen = useCallback(
    (voucherNo: string) => router.push(`/sale-supplies/${voucherNo}`),
    [router]
  );

  const handleCopy = useCallback(
    (voucherNo: string) =>
      router.push({
        pathname: '/sale-supplies/[voucherNo]',
        params: { voucherNo, mode: 'copy' },
      }),
    [router]
  );

  const renderItem = useCallback(
    ({ item }: { item: SaleSupply }) => (
      <SaleSupplyCard item={item} onOpen={handleOpen} onCopy={handleCopy} />
    ),
    [handleOpen, handleCopy]
  );

  const onEndReached = useCallback(() => {
    if (suppliesQuery.hasNextPage && !suppliesQuery.isFetchingNextPage) {
      suppliesQuery.fetchNextPage();
    }
  }, [suppliesQuery]);

  const fabBottom = Math.max(insets.bottom + 18, Theme.spacing.lg);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScreenSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search voucher #, item, or supply order..."
      />

      {suppliesQuery.isPending ? (
        <ListRowSkeleton count={7} />
      ) : suppliesQuery.isError && supplies.length === 0 ? (
        <ErrorState
          message="Could not load sale supplies."
          onRetry={() => suppliesQuery.refetch()}
        />
      ) : (
        <FlatList
          data={supplies}
          keyExtractor={(item) => item.voucherNo}
          renderItem={renderItem}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          ListFooterComponent={
            suppliesQuery.isFetchingNextPage ? (
              <ActivityIndicator style={{ marginVertical: 16 }} color={Theme.colors.primary} />
            ) : undefined
          }
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl
              refreshing={suppliesQuery.isRefetching && !suppliesQuery.isFetchingNextPage}
              onRefresh={() => {
                suppliesQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="car-outline"
              title={debouncedSearch ? 'No matching supplies' : 'No sale supplies yet'}
              subtitle={
                debouncedSearch
                  ? 'Try another item or voucher number.'
                  : 'Tap + below to create your first sale supply.'
              }
            />
          }
        />
      )}

      <View style={[styles.fabContainer, { bottom: fabBottom }]}>
        <TouchableOpacity
          style={styles.registerFab}
          activeOpacity={0.85}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            router.push(
              isWandaFeature
                ? '/sale-supplies/wanda-customer-register'
                : '/sale-supplies/normal-customer-register'
            );
          }}
        >
          <Ionicons
            name="people-outline"
            size={19}
            color={Theme.colors.primary}
            style={{ marginRight: 6 }}
          />
          <Text style={styles.registerFabText}>Customer Register</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.fab}
          activeOpacity={0.85}
          accessibilityLabel="Create new sale supply"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            router.push('/sale-supplies/new');
          }}
        >
          <Ionicons name="add" size={26} color={Theme.colors.white} />
        </TouchableOpacity>
      </View>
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
    backgroundColor: Theme.colors.warningSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.radii.xs,
  },
  voucherNo: {
    fontSize: 12,
    color: Theme.colors.warningDark,
    fontWeight: '700',
  },
  date: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    fontWeight: '500',
  },
  cardBody: {
    marginBottom: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  profileBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.infoSoft,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.radii.xs,
    marginTop: 6,
  },
  profileText: {
    fontSize: 12,
    color: Theme.colors.info,
    fontWeight: '600',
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
  fabContainer: {
    position: 'absolute',
    right: Theme.spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  registerFab: {
    backgroundColor: Theme.colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 48,
    borderRadius: Theme.radii.round,
    borderWidth: 1.5,
    borderColor: Theme.colors.primary,
    ...Theme.shadows.md,
  },
  registerFabText: {
    color: Theme.colors.primary,
    fontWeight: '700',
    fontSize: 13,
  },
  fab: {
    backgroundColor: Theme.colors.primary,
    width: Theme.layout.fabSize,
    height: Theme.layout.fabSize,
    borderRadius: Theme.radii.round,
    justifyContent: 'center',
    alignItems: 'center',
    ...Theme.shadows.lg,
  },
});
