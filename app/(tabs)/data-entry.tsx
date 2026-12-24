import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Theme } from '../../constants/theme';
import { usePermissions } from '../../hooks/usePermissions';

interface EntryTileProps {
  title: string;
  desc: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  softBg: string;
  onPress: () => void;
}

const EntryTile = React.memo<EntryTileProps>(function EntryTile({
  title,
  desc,
  icon,
  color,
  softBg,
  onPress,
}) {
  return (
    <TouchableOpacity
      style={styles.tile}
      activeOpacity={0.78}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
    >
      <View style={styles.tileTopRow}>
        <View style={[styles.iconContainer, { backgroundColor: softBg }]}>
          <Ionicons name={icon} size={24} color={color} />
        </View>
        <Ionicons name="chevron-forward" size={16} color={Theme.colors.textMuted} />
      </View>
      <Text style={styles.tileTitle} numberOfLines={2}>
        {title}
      </Text>
      <Text style={styles.tileDesc} numberOfLines={2}>
        {desc}
      </Text>
    </TouchableOpacity>
  );
});

export default function DataEntryScreen() {
  const router = useRouter();
  const { hasPermission } = usePermissions();

  const showReceipts = hasPermission('View', 'ReceiptVouchers');
  const showSales = hasPermission('View', 'Sales') || hasPermission('View', 'POSSales');
  const showSaleSupplies = hasPermission('View', 'SaleSupplies');
  const showPayments = hasPermission('View', 'PaymentVouchers');
  const showPurchases = hasPermission('View', 'Purchases');
  const showSaleReturns = hasPermission('View', 'SaleReturns') || showSales;
  const showPurchaseReturns = hasPermission('View', 'PurchaseReturns') || showPurchases;
  const noDataEntryVisible =
    !showReceipts &&
    !showSales &&
    !showSaleSupplies &&
    !showPayments &&
    !showPurchases &&
    !showSaleReturns &&
    !showPurchaseReturns;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Data Entry</Text>
          <Text style={styles.subtitle}>Record daily vouchers &amp; transactions</Text>
        </View>

        {noDataEntryVisible ? (
          <View style={styles.noAccessContainer}>
            <Ionicons name="lock-closed-outline" size={44} color={Theme.colors.textMuted} />
            <Text style={styles.noAccessText}>You do not have access to any data entries.</Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {showReceipts && (
              <>
                <EntryTile
                  title="Receipt"
                  desc="Cash & bank receipts"
                  icon="document-text-outline"
                  color={Theme.colors.primary}
                  softBg={Theme.colors.primarySoft}
                  onPress={() => router.push('/receipts')}
                />
                <EntryTile
                  title="Bulk Receipt"
                  desc="Collect from multiple customers"
                  icon="documents-outline"
                  color={Theme.colors.success}
                  softBg={Theme.colors.successSoft}
                  onPress={() => router.push('/receipts/bulk')}
                />
              </>
            )}

            {showSales && (
              <>
                <EntryTile
                  title="Sale"
                  desc="Customer sale vouchers"
                  icon="pricetag-outline"
                  color={Theme.colors.info}
                  softBg={Theme.colors.infoSoft}
                  onPress={() => router.push('/sales' as any)}
                />
                <EntryTile
                  title="Daily Closing"
                  desc="Physical stock & daily sales"
                  icon="clipboard-outline"
                  color={Theme.colors.secondary}
                  softBg={Theme.colors.secondarySoft}
                  onPress={() => router.push('/daily-stock-closings' as any)}
                />
              </>
            )}

            {showSaleSupplies && (
              <EntryTile
                title="Sale Supply"
                desc="Supply to multiple customers"
                icon="car-outline"
                color={Theme.colors.warning}
                softBg={Theme.colors.warningSoft}
                onPress={() => router.push('/sale-supplies')}
              />
            )}

            {showPayments && (
              <>
                <EntryTile
                  title="Payment"
                  desc="Cash & bank payments"
                  icon="wallet-outline"
                  color={Theme.colors.danger}
                  softBg={Theme.colors.dangerSoft}
                  onPress={() => router.push('/payments')}
                />
                <EntryTile
                  title="Expenses"
                  desc="Daily shop & utility expenses"
                  icon="cash-outline"
                  color={Theme.colors.dangerDark}
                  softBg={Theme.colors.dangerSoft}
                  onPress={() => router.push('/expenses' as any)}
                />
              </>
            )}

            {showPurchases && (
              <EntryTile
                title="Purchase"
                desc="Supplier purchase vouchers"
                icon="cart-outline"
                color={Theme.colors.purple}
                softBg={Theme.colors.purpleSoft}
                onPress={() => router.push('/purchases' as any)}
              />
            )}

            {showSaleReturns && (
              <EntryTile
                title="Sale Return"
                desc="Customer returned items"
                icon="return-down-back-outline"
                color={Theme.colors.warningDark}
                softBg={Theme.colors.warningSoft}
                onPress={() => router.push('/sale-returns' as any)}
              />
            )}

            {showPurchaseReturns && (
              <EntryTile
                title="Purchase Return"
                desc="Return items to suppliers"
                icon="return-up-back-outline"
                color={Theme.colors.purple}
                softBg={Theme.colors.purpleSoft}
                onPress={() => router.push('/purchase-returns' as any)}
              />
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  content: {
    padding: Theme.spacing.md,
    paddingBottom: 96,
  },
  header: {
    marginBottom: Theme.spacing.md,
    marginTop: Theme.spacing.xs,
  },
  title: {
    ...Theme.typography.h2,
    color: Theme.colors.text,
  },
  subtitle: {
    fontSize: 13,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  tile: {
    width: '48.2%',
    backgroundColor: Theme.colors.surface,
    padding: 14,
    borderRadius: Theme.radii.lg,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    minHeight: 124,
    justifyContent: 'space-between',
    ...Theme.shadows.xs,
  },
  tileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: Theme.radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tileTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  tileDesc: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    marginTop: 3,
    lineHeight: 16,
  },
  noAccessContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Theme.spacing.xl * 2,
  },
  noAccessText: {
    fontSize: 15,
    color: Theme.colors.textSecondary,
    marginTop: Theme.spacing.md,
    textAlign: 'center',
  },
});
