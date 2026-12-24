import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { Theme } from '../../constants/theme';
import { useAppStore } from '../../store/appStore';
import { useDebounce } from '../../hooks/useDebounce';
import { queryKeys } from '../../services/queryClient';
import { vendorService, VendorResponse } from '../../services/vendorService';
import {
  EmptyState,
  ErrorState,
  FloatingActionButton,
  ScreenSearchBar,
} from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const VendorCard = React.memo<{
  item: VendorResponse;
  onPress: (account: string) => void;
}>(function VendorCard({ item, onPress }) {
  return (
  <TouchableOpacity
    style={styles.card}
    activeOpacity={0.75}
    onPress={() => onPress(item.account)}
  >
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={styles.listAvatarContainer}>
        {item.mediaUrl ? (
          <Image
            source={{ uri: item.mediaUrl }}
            style={styles.listAvatarImage}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
          />
        ) : (
          <Ionicons name="business-outline" size={20} color={Theme.colors.textMuted} />
        )}
      </View>

      <View style={{ flex: 1, marginLeft: 12 }}>
        <View style={styles.cardHeader}>
          <Text style={styles.title} numberOfLines={1}>
            {item.title}
          </Text>
          <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
            {item.sortIndex != null && (
              <View style={[styles.statusBadge, { backgroundColor: Theme.colors.primarySoft }]}>
                <Text style={[styles.statusText, { color: Theme.colors.primary }]}>
                  #{item.sortIndex}
                </Text>
              </View>
            )}
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: item.active ? Theme.colors.successSoft : Theme.colors.dangerSoft },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  { color: item.active ? Theme.colors.successDark : Theme.colors.danger },
                ]}
              >
                {item.active ? 'Active' : 'Inactive'}
              </Text>
            </View>
          </View>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="call-outline" size={13} color={Theme.colors.textMuted} />
          <Text style={styles.infoText}>{item.phone1 || 'No Phone'}</Text>
        </View>
        {item.email ? (
          <View style={styles.infoRow}>
            <Ionicons name="mail-outline" size={13} color={Theme.colors.textMuted} />
            <Text style={styles.infoText} numberOfLines={1}>
              {item.email}
            </Text>
          </View>
        ) : null}
      </View>
    </View>

    <View style={styles.cardFooter}>
      <Text style={styles.accountNo}>{item.account}</Text>
      <Ionicons name="chevron-forward" size={16} color={Theme.colors.textMuted} />
    </View>
  </TouchableOpacity>
  );
});

export default function VendorsListScreen() {
  const router = useRouter();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  const vendorsQuery = useQuery<VendorResponse[]>({
    queryKey: queryKeys.lists.vendors(tenantId),
    queryFn: async () => (await vendorService.getVendors()) || [],
  });

  const filteredVendors = useMemo(() => {
    const list = vendorsQuery.data ?? [];
    if (!debouncedSearch) return list;
    return list.filter(
      (v) =>
        v.title.toLowerCase().includes(debouncedSearch) ||
        v.account.toLowerCase().includes(debouncedSearch) ||
        (v.phone1 && v.phone1.toLowerCase().includes(debouncedSearch)) ||
        (v.email && v.email.toLowerCase().includes(debouncedSearch))
    );
  }, [vendorsQuery.data, debouncedSearch]);

  const handleOpen = useCallback((account: string) => router.push(`/vendors/${account}`), [router]);

  const renderItem = useCallback(
    ({ item }: { item: VendorResponse }) => <VendorCard item={item} onPress={handleOpen} />,
    [handleOpen]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScreenSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search by name, phone, or account..."
      />

      {vendorsQuery.isPending ? (
        <ListRowSkeleton count={7} />
      ) : vendorsQuery.isError && !vendorsQuery.data ? (
        <ErrorState
          message="Could not load vendors."
          onRetry={() => vendorsQuery.refetch()}
        />
      ) : (
        <FlatList
          data={filteredVendors}
          keyExtractor={(item) => item.account}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={vendorsQuery.isRefetching && !vendorsQuery.isPending}
              onRefresh={() => {
                vendorsQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="business-outline"
              title={debouncedSearch ? 'No matching vendors' : 'No vendors found'}
              subtitle={
                debouncedSearch
                  ? 'Try another vendor name, phone, or account ID.'
                  : 'Tap + below to add your first vendor.'
              }
            />
          }
        />
      )}

      <FloatingActionButton
        accessibilityLabel="Add new vendor"
        onPress={() => router.push('/vendors/new')}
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
    padding: 14,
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
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.colors.text,
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: Theme.radii.xs,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 6,
  },
  infoText: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    flex: 1,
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
  accountNo: {
    fontSize: 12,
    color: Theme.colors.textMuted,
    fontFamily: 'monospace',
  },
  listAvatarContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Theme.colors.surfaceMuted,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
  },
  listAvatarImage: {
    width: '100%',
    height: '100%',
  },
});
