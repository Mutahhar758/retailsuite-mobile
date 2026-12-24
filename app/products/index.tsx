import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { Theme } from '../../constants/theme';
import { useAppStore } from '../../store/appStore';
import { useDebounce } from '../../hooks/useDebounce';
import { useItemCategoriesLookup } from '../../hooks/useMasterLookups';
import { queryKeys } from '../../services/queryClient';
import { inventoryService, Item } from '../../services/inventoryService';
import { formatCurrency } from '../../utils/numberUtils';
import {
  EmptyState,
  ErrorState,
  FloatingActionButton,
  ScreenSearchBar,
} from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const ProductCard = React.memo<{
  item: Item;
  categoryName: string;
  onPress: (id: string) => void;
}>(function ProductCard({ item, categoryName, onPress }) {
  const isService = item.itemType === 'Service';
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.75} onPress={() => onPress(item.id)}>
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
            <Ionicons
              name={isService ? 'construct-outline' : 'cube-outline'}
              size={22}
              color={Theme.colors.textMuted}
            />
          )}
        </View>

        <View style={{ flex: 1, marginLeft: 12 }}>
          <View style={styles.cardHeader}>
            <Text style={styles.title} numberOfLines={1}>
              {item.title}
            </Text>
            <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
              {item.sortIndex != null && (
                <View style={[styles.typeBadge, { backgroundColor: Theme.colors.primarySoft }]}>
                  <Text style={[styles.typeText, { color: Theme.colors.primary }]}>
                    #{item.sortIndex}
                  </Text>
                </View>
              )}
              <View
                style={[
                  styles.typeBadge,
                  {
                    backgroundColor: isService
                      ? Theme.colors.secondarySoft
                      : Theme.colors.primarySoft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.typeText,
                    { color: isService ? Theme.colors.secondary : Theme.colors.primary },
                  ]}
                >
                  {item.itemType || 'Product'}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.row}>
            <View style={styles.infoCol}>
              <Text style={styles.labelText}>Category</Text>
              <Text style={styles.valueText} numberOfLines={1}>
                {categoryName}
              </Text>
            </View>
            <View style={styles.infoCol}>
              <Text style={styles.labelText}>Rate</Text>
              <Text style={styles.valueText} numberOfLines={1}>
                {formatCurrency(item.priRate, { decimals: 2 })}
                {item.primaryUnit ? ` / ${item.primaryUnit}` : ''}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.skuText} numberOfLines={1}>
          {item.barcode
            ? `Barcode: ${item.barcode}`
            : item.itemKey
            ? `Key: ${item.itemKey}`
            : `ID: ${item.id}`}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={Theme.colors.textMuted} />
      </View>
    </TouchableOpacity>
  );
});

export default function ProductsListScreen() {
  const router = useRouter();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  const productsQuery = useQuery<Item[]>({
    queryKey: queryKeys.lists.products(tenantId),
    queryFn: async () => (await inventoryService.getItems()) || [],
  });

  const { categoryMap } = useItemCategoriesLookup();

  const filteredProducts = useMemo(() => {
    const products = productsQuery.data ?? [];
    if (!debouncedSearch) return products;
    return products.filter(
      (item) =>
        item.title.toLowerCase().includes(debouncedSearch) ||
        (item.barcode && item.barcode.toLowerCase().includes(debouncedSearch)) ||
        (item.itemKey && item.itemKey.toLowerCase().includes(debouncedSearch))
    );
  }, [productsQuery.data, debouncedSearch]);

  const handleOpen = useCallback((id: string) => router.push(`/products/${id}`), [router]);

  const renderItem = useCallback(
    ({ item }: { item: Item }) => (
      <ProductCard
        item={item}
        categoryName={
          item.itemCategoryTitle ||
          (item.itemCategoryCode ? categoryMap[item.itemCategoryCode] : undefined) ||
          item.itemCategoryCode ||
          'General'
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
        placeholder="Search by title, barcode, or key..."
      />

      {productsQuery.isPending ? (
        <ListRowSkeleton count={7} />
      ) : productsQuery.isError && !productsQuery.data ? (
        <ErrorState
          message="Could not load products catalog."
          onRetry={() => productsQuery.refetch()}
        />
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={productsQuery.isRefetching && !productsQuery.isPending}
              onRefresh={() => {
                productsQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="cube-outline"
              title={debouncedSearch ? 'No matching products' : 'No products found'}
              subtitle={
                debouncedSearch
                  ? 'Try another product name or barcode.'
                  : 'Tap + below to add your first product.'
              }
            />
          }
        />
      )}

      <FloatingActionButton
        accessibilityLabel="Add new product"
        onPress={() => router.push('/products/new')}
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
    marginBottom: 6,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.colors.text,
    flex: 1,
    marginRight: 8,
  },
  typeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Theme.radii.xs,
  },
  typeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  infoCol: {
    flex: 1,
  },
  labelText: {
    fontSize: 10,
    color: Theme.colors.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  valueText: {
    fontSize: 13,
    color: Theme.colors.text,
    fontWeight: '600',
    marginTop: 2,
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
  skuText: {
    fontSize: 12,
    color: Theme.colors.textMuted,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    flex: 1,
  },
  listAvatarContainer: {
    width: 52,
    height: 52,
    borderRadius: Theme.radii.md,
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
