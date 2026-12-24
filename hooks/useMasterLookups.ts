import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppStore } from '../store/appStore';
import { LOOKUP_STALE_TIME, queryKeys } from '../services/queryClient';
import { chartOfAccountService, ChartOfAccountHeadDto } from '../services/chartOfAccountService';
import { inventoryService, Item, Unit } from '../services/inventoryService';
import { narrationService, NarrationDto } from '../services/narrationService';
import { itemCategoryService, ItemCategoryDto } from '../services/itemCategoryService';
import {
  customerCategoryService,
  CustomerCategoryLookupResponse,
} from '../services/customerCategoryService';

export function useCustomerAccountsLookup(enabled: boolean = true) {
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  return useQuery<ChartOfAccountHeadDto[]>({
    queryKey: queryKeys.lookups.customerAccounts(tenantId),
    queryFn: async () => (await chartOfAccountService.getCustomerAccounts()) || [],
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });
}

export function useSupplierAccountsLookup(enabled: boolean = true) {
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  return useQuery<ChartOfAccountHeadDto[]>({
    queryKey: queryKeys.lookups.supplierAccounts(tenantId),
    queryFn: async () => (await chartOfAccountService.getSupplierAccounts()) || [],
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });
}

export function useCashBankAccountsLookup(enabled: boolean = true) {
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  return useQuery<ChartOfAccountHeadDto[]>({
    queryKey: queryKeys.lookups.cashBankAccounts(tenantId),
    queryFn: async () => (await chartOfAccountService.getCashBankAccounts()) || [],
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });
}

export function useDetailAccountsLookup(enabled: boolean = true) {
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  return useQuery<ChartOfAccountHeadDto[]>({
    queryKey: queryKeys.lookups.detailAccounts(tenantId),
    queryFn: async () => (await chartOfAccountService.getDetailAccounts()) || [],
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });
}

export function useItemsLookup(
  options?: { includeLastPurchaseRate?: boolean; enabled?: boolean }
) {
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const includeLastPurchaseRate = options?.includeLastPurchaseRate ?? false;
  const enabled = options?.enabled ?? true;

  const query = useQuery<Item[]>({
    queryKey: queryKeys.lookups.items(tenantId, includeLastPurchaseRate),
    queryFn: async () =>
      (await inventoryService.getItemsLookup(undefined, includeLastPurchaseRate)) || [],
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });

  // O(1) lookup map so sale/purchase/supply line renders never do O(N) items.find()
  const itemsById = useMemo(() => {
    const map = new Map<string, Item>();
    if (query.data) {
      for (const item of query.data) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [query.data]);

  return {
    ...query,
    items: query.data ?? [],
    itemsById,
  };
}

export function useUnitsLookup(enabled: boolean = true) {
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  return useQuery<Unit[]>({
    queryKey: queryKeys.lookups.units(tenantId),
    queryFn: async () => (await inventoryService.getUnits()) || [],
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });
}

export function useNarrationsLookup(enabled: boolean = true) {
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  return useQuery<NarrationDto[]>({
    queryKey: queryKeys.lookups.narrations(tenantId),
    queryFn: async () => (await narrationService.getActiveNarrationsLookup()) || [],
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });
}

export function useItemCategoriesLookup(enabled: boolean = true) {
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const query = useQuery<ItemCategoryDto[]>({
    queryKey: queryKeys.lookups.itemCategories(tenantId),
    queryFn: async () => (await itemCategoryService.getActiveItemCategoriesLookup()) || [],
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });

  const categoryMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (query.data) {
      for (const cat of query.data) {
        map[cat.code] = cat.title;
      }
    }
    return map;
  }, [query.data]);

  return {
    ...query,
    categories: query.data ?? [],
    categoryMap,
  };
}

export function useCustomerCategoriesLookup(enabled: boolean = true) {
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const query = useQuery<CustomerCategoryLookupResponse[]>({
    queryKey: queryKeys.lookups.customerCategories(tenantId),
    queryFn: async () => (await customerCategoryService.getLookup()) || [],
    staleTime: LOOKUP_STALE_TIME,
    enabled,
  });

  const categoryMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (query.data) {
      for (const cat of query.data) {
        map[cat.code] = cat.title;
      }
    }
    return map;
  }, [query.data]);

  return {
    ...query,
    categories: query.data ?? [],
    categoryMap,
  };
}
