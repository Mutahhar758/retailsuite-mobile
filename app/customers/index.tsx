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
import { useCustomerCategoriesLookup } from '../../hooks/useMasterLookups';
import { queryKeys } from '../../services/queryClient';
import { customerService, CustomerResponse } from '../../services/customerService';
import {
  EmptyState,
  ErrorState,
  FloatingActionButton,
  ScreenSearchBar,
} from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const CustomerCard = React.memo<{
  item: CustomerResponse;
  categoryTitle?: string;
  onPress: (account: string) => void;
}>(function CustomerCard({ item, categoryTitle, onPress }) {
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
          <Ionicons name="person-outline" size={20} color={Theme.colors.textMuted} />
        )}
      </View>

      <View style={{ flex: 1, marginLeft: 12 }}>
        <View style={styles.cardHeader}>
          <Text style={styles.title} numberOfLines={1}>
            {item.title}
          </Text>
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

        <View style={styles.badgesWrap}>
          {item.sortIndex != null && (
            <View style={[styles.statusBadge, { backgroundColor: Theme.colors.primarySoft }]}>
              <Text style={[styles.statusText, { color: Theme.colors.primary }]}>
                #{item.sortIndex}
              </Text>
            </View>
          )}
          {Boolean(categoryTitle) && (
            <View style={[styles.statusBadge, { backgroundColor: Theme.colors.successSoft }]}>
              <Text style={[styles.statusText, { color: Theme.colors.successDark }]}>
                {categoryTitle}
              </Text>
            </View>
          )}
          {Boolean(item.isSubAccount || item.parentCustomerAccountId) && (
            <View style={[styles.statusBadge, { backgroundColor: Theme.colors.secondarySoft }]}>
              <Text style={[styles.statusText, { color: Theme.colors.secondary }]}>
                Sub-Account
              </Text>
            </View>
          )}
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
      <Text style={styles.accountNo} numberOfLines={1}>
        {item.account}
        {item.parentCustomerTitle ? ` · Sub of: ${item.parentCustomerTitle}` : ''}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={Theme.colors.textMuted} />
    </View>
  </TouchableOpacity>
  );
});

export default function CustomersListScreen() {
  const router = useRouter();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  const customersQuery = useQuery<CustomerResponse[]>({
    queryKey: queryKeys.lists.customers(tenantId),
    queryFn: async () => (await customerService.getCustomers()) || [],
  });

  const { categoryMap } = useCustomerCategoriesLookup();

  const filteredCustomers = useMemo(() => {
    const list = customersQuery.data ?? [];
    if (!debouncedSearch) return list;
    return list.filter(
      (c) =>
        c.title.toLowerCase().includes(debouncedSearch) ||
        c.account.toLowerCase().includes(debouncedSearch) ||
        (c.phone1 && c.phone1.toLowerCase().includes(debouncedSearch)) ||
        (c.email && c.email.toLowerCase().includes(debouncedSearch))
    );
  }, [customersQuery.data, debouncedSearch]);

  const handleOpen = useCallback((account: string) => router.push(`/customers/${account}`), [router]);

  const renderItem = useCallback(
    ({ item }: { item: CustomerResponse }) => (
      <CustomerCard
        item={item}
        categoryTitle={
          item.customerCategoryTitle ||
          (item.customerCategoryId ? categoryMap[item.customerCategoryId] : undefined)
        }
        onPress={handleOpen}
      />
    ),
    [categoryMap, handleOpen]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScreenSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search by name, phone, or account..."
      />

      {customersQuery.isPending ? (
        <ListRowSkeleton count={7} />
      ) : customersQuery.isError && !customersQuery.data ? (
        <ErrorState
          message="Could not load customers."
          onRetry={() => customersQuery.refetch()}
        />
      ) : (
        <FlatList
          data={filteredCustomers}
          keyExtractor={(item) => item.account}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={customersQuery.isRefetching && !customersQuery.isPending}
              onRefresh={() => {
                customersQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              title={debouncedSearch ? 'No matching customers' : 'No customers found'}
              subtitle={
                debouncedSearch
                  ? 'Try another name, phone, or account ID.'
                  : 'Tap + below to add your first customer.'
              }
            />
          }
        />
      )}

      <FloatingActionButton
        accessibilityLabel="Add new customer"
        onPress={() => router.push('/customers/new')}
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
  badgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 5,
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
    flex: 1,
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
