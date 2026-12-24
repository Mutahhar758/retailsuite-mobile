import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Theme } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePermissions } from '../../hooks/usePermissions';

const REPORT_PERMISSIONS = [
  'Permissions.Reports.View',
  'Permissions.AccountStatement.View',
  'Permissions.AccountStatementWithDue.View',
  'Permissions.AccountBalance.View',
  'Permissions.TrialBalance.View',
  'Permissions.StockBalance.View',
  'Permissions.StockLedger.View',
  'Permissions.IncomeSummary.View',
  'Permissions.BalanceSheet.View',
  'Permissions.CustomerBill.View',
  'Permissions.VendorBill.View',
  'Permissions.CustomerBalanceRecovery.View',
  'Permissions.PurchaseSupplyComparison.View',
  'Permissions.MilkComparison.View',
  'Permissions.ProfitByCustomer.View',
  'Permissions.ProfitByItem.View',
  'Permissions.SaleSummary.View',
  'Permissions.PurchaseSummary.View',
  'Permissions.MiscReports.View',
];

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { isOwner, hasPermission, hasAnyPermission } = usePermissions();

  const showKhata =
    isOwner ||
    hasPermission('View', 'ReceiptVouchers') ||
    hasPermission('View', 'PaymentVouchers') ||
    hasPermission('View', 'AccountStatement');

  const showDataEntry =
    isOwner ||
    hasPermission('View', 'ReceiptVouchers') ||
    hasPermission('View', 'SaleSupplies') ||
    hasPermission('View', 'Sales') ||
    hasPermission('View', 'POSSales') ||
    hasPermission('View', 'PaymentVouchers') ||
    hasPermission('View', 'Purchases');

  const showReports = isOwner || hasAnyPermission(REPORT_PERMISSIONS);

  const showSetup =
    isOwner ||
    hasPermission('View', 'Customers') ||
    hasPermission('View', 'Suppliers') ||
    hasPermission('View', 'Vendors') ||
    hasPermission('View', 'InventoryItems');

  const bottomPadding = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Theme.colors.primary,
        tabBarInactiveTintColor: Theme.colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
        tabBarStyle: {
          backgroundColor: Theme.colors.surface,
          borderTopColor: Theme.colors.border,
          borderTopWidth: 1,
          height: 58 + bottomPadding,
          paddingBottom: bottomPadding,
          paddingTop: 8,
          ...Theme.shadows.sm,
        },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'grid' : 'grid-outline'} size={22} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="khata"
        options={{
          title: 'Khata',
          href: showKhata ? undefined : (null as any),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'book' : 'book-outline'} size={22} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="data-entry"
        options={{
          title: 'Data Entry',
          href: showDataEntry ? undefined : (null as any),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'create' : 'create-outline'}
              size={22}
              color={color as string}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: 'Reports',
          href: showReports ? undefined : (null as any),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'bar-chart' : 'bar-chart-outline'}
              size={22}
              color={color as string}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="setup"
        options={{
          title: 'Setup',
          href: showSetup ? undefined : (null as any),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'settings' : 'settings-outline'}
              size={22}
              color={color as string}
            />
          ),
        }}
      />
    </Tabs>
  );
}
