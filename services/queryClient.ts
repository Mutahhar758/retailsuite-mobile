import { QueryClient } from '@tanstack/react-query';

/**
 * Shared TanStack Query client tuned for RetailSuite Mobile:
 * - Instant SWR rendering on tab switches & back-navigation
 * - Automatic request deduplication across parallel widgets
 * - Safe tenant isolation via tenant-scoped query keys + clearTenantCache()
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000, // 1 minute fresh window for transactional screens
      gcTime: 10 * 60_000, // Keep inactive cache in memory for 10 minutes
      retry: (failureCount, error: any) => {
        // Never retry auth or 4xx client errors
        const status = error?.response?.status;
        if (error?.name === 'AuthExpiredError' || (status && status >= 400 && status < 500)) {
          return false;
        }
        return failureCount < 1;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 0,
    },
  },
});

export const LOOKUP_STALE_TIME = 5 * 60_000; // 5 minutes for master lookups

export const queryKeys = {
  dashboard: {
    all: (tenantId: string | null) => ['dashboard', tenantId] as const,
    stats: (tenantId: string | null, from: string, to: string) =>
      ['dashboard', tenantId, 'stats', from, to] as const,
    salesTrend: (tenantId: string | null, from: string, to: string, granularity: string) =>
      ['dashboard', tenantId, 'salesTrend', from, to, granularity] as const,
    cashFlowTrend: (tenantId: string | null, from: string, to: string, granularity: string) =>
      ['dashboard', tenantId, 'cashFlowTrend', from, to, granularity] as const,
    expensesByCategory: (tenantId: string | null, from: string, to: string) =>
      ['dashboard', tenantId, 'expensesByCategory', from, to] as const,
    recentExpenses: (tenantId: string | null, from: string, to: string) =>
      ['dashboard', tenantId, 'recentExpenses', from, to] as const,
    stockStatus: (tenantId: string | null, asOfDate: string) =>
      ['dashboard', tenantId, 'stockStatus', asOfDate] as const,
    recentPayments: (tenantId: string | null, from: string, to: string) =>
      ['dashboard', tenantId, 'recentPayments', from, to] as const,
  },
  khata: {
    all: (tenantId: string | null) => ['khata', tenantId] as const,
    parties: (tenantId: string | null) => ['khata', tenantId, 'parties'] as const,
    ledger: (tenantId: string | null, accountId: string, fromDate: string, toDate: string) =>
      ['khata', tenantId, 'ledger', accountId, fromDate, toDate] as const,
  },
  lists: {
    sales: (tenantId: string | null, searchTerm: string) =>
      ['lists', tenantId, 'sales', searchTerm] as const,
    purchases: (tenantId: string | null) => ['lists', tenantId, 'purchases'] as const,
    receipts: (tenantId: string | null) => ['lists', tenantId, 'receipts'] as const,
    payments: (tenantId: string | null) => ['lists', tenantId, 'payments'] as const,
    saleSupplies: (tenantId: string | null) => ['lists', tenantId, 'saleSupplies'] as const,
    dailyStockClosings: (tenantId: string | null) =>
      ['lists', tenantId, 'dailyStockClosings'] as const,
    expenses: (tenantId: string | null) => ['lists', tenantId, 'expenses'] as const,
    saleReturns: (tenantId: string | null) => ['lists', tenantId, 'saleReturns'] as const,
    purchaseReturns: (tenantId: string | null) => ['lists', tenantId, 'purchaseReturns'] as const,
    products: (tenantId: string | null) => ['lists', tenantId, 'products'] as const,
    customers: (tenantId: string | null) => ['lists', tenantId, 'customers'] as const,
    vendors: (tenantId: string | null) => ['lists', tenantId, 'vendors'] as const,
  },
  lookups: {
    customerAccounts: (tenantId: string | null) =>
      ['lookups', tenantId, 'customerAccounts'] as const,
    supplierAccounts: (tenantId: string | null) =>
      ['lookups', tenantId, 'supplierAccounts'] as const,
    cashBankAccounts: (tenantId: string | null) =>
      ['lookups', tenantId, 'cashBankAccounts'] as const,
    detailAccounts: (tenantId: string | null) =>
      ['lookups', tenantId, 'detailAccounts'] as const,
    items: (tenantId: string | null, includeLastPurchaseRate: boolean = false) =>
      ['lookups', tenantId, 'items', includeLastPurchaseRate] as const,
    units: (tenantId: string | null) => ['lookups', tenantId, 'units'] as const,
    narrations: (tenantId: string | null) => ['lookups', tenantId, 'narrations'] as const,
    itemCategories: (tenantId: string | null) =>
      ['lookups', tenantId, 'itemCategories'] as const,
    customerCategories: (tenantId: string | null) =>
      ['lookups', tenantId, 'customerCategories'] as const,
  },
};

/**
 * Clears all cached server data (call on logout or organization/tenant switch).
 */
export function clearTenantCache() {
  queryClient.clear();
}
