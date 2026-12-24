import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import dayjs from 'dayjs';
import { Theme } from '../../constants/theme';
import { useAppStore } from '../../store/appStore';
import { usePermissions } from '../../hooks/usePermissions';
import { useDebounce } from '../../hooks/useDebounce';
import {
  useCashBankAccountsLookup,
  useCustomerAccountsLookup,
  useItemCategoriesLookup,
  useSupplierAccountsLookup,
} from '../../hooks/useMasterLookups';
import { queryKeys } from '../../services/queryClient';
import {
  DailyStockClosingItemLine,
  dailyStockClosingService,
} from '../../services/dailyStockClosingService';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, round } from '../../utils/numberUtils';
import { InlineSearchSelect } from '../../components/ui/InlineSearchSelect';
import { KeyboardAwareContainer } from '../../components/ui/KeyboardAwareContainer';
import { useToast } from '../../components/ui/ToastProvider';
import { EmptyState, ErrorState } from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

interface EditableStockRow extends DailyStockClosingItemLine {
  manualPurchased?: boolean;
}

const StockClosingRow = React.memo<{
  item: EditableStockRow;
  onClosingQtyChange: (itemId: string, val: number) => void;
  onPurchasedQtyChange: (itemId: string, val: number) => void;
  onRateChange: (itemId: string, field: 'purchaseRate' | 'saleRate', val: number) => void;
}>(function StockClosingRow({ item, onClosingQtyChange, onPurchasedQtyChange, onRateChange }) {
  const [showRates, setShowRates] = useState(false);
  const [closingDraft, setClosingDraft] = useState<string | null>(null);
  const [purchasedDraft, setPurchasedDraft] = useState<string | null>(null);

  const hasChange = item.purchasedQty > 0 || item.soldQty > 0;
  const lineSaleAmt = round(item.soldQty * item.saleRate, 2);
  const linePurchaseAmt = round(item.purchasedQty * item.purchaseRate, 2);

  return (
    <View style={[styles.rowCard, hasChange && styles.rowCardChanged]}>
      {/* Product Header */}
      <View style={styles.rowHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {item.itemKey || item.itemId}
            {item.unitTitle ? ` · ${item.unitTitle}` : ''}
            {item.categoryTitle ? ` · ${item.categoryTitle}` : ''}
          </Text>
        </View>
        <View style={styles.openingPill}>
          <Text style={styles.openingPillLabel}>Open</Text>
          <Text style={styles.openingPillValue}>{item.openingQty}</Text>
        </View>
      </View>

      {/* Primary Inputs: Closing Count, Purchased Qty, Auto Sold Qty */}
      <View style={styles.qtyRow}>
        <View style={styles.qtyField}>
          <Text style={styles.fieldLabel}>Closing Count</Text>
          <TextInput
            style={styles.qtyInput}
            keyboardType="decimal-pad"
            selectTextOnFocus
            value={closingDraft !== null ? closingDraft : String(item.closingQty)}
            onChangeText={(txt) => {
              setClosingDraft(txt);
              const parsed = parseFloat(txt);
              onClosingQtyChange(item.itemId, isNaN(parsed) ? 0 : Math.max(0, parsed));
            }}
            onBlur={() => setClosingDraft(null)}
          />
        </View>

        <View style={styles.qtyField}>
          <Text style={styles.fieldLabel}>Purchased</Text>
          <TextInput
            style={styles.qtyInput}
            keyboardType="decimal-pad"
            selectTextOnFocus
            value={purchasedDraft !== null ? purchasedDraft : String(item.purchasedQty)}
            onChangeText={(txt) => {
              setPurchasedDraft(txt);
              const parsed = parseFloat(txt);
              onPurchasedQtyChange(item.itemId, isNaN(parsed) ? 0 : Math.max(0, parsed));
            }}
            onBlur={() => setPurchasedDraft(null)}
          />
        </View>

        <View style={styles.soldBox}>
          <Text style={styles.fieldLabel}>Sold Qty</Text>
          <View
            style={[
              styles.soldBadge,
              {
                backgroundColor:
                  item.soldQty > 0 ? Theme.colors.successSoft : Theme.colors.surfaceMuted,
              },
            ]}
          >
            <Text
              style={[
                styles.soldValue,
                {
                  color: item.soldQty > 0 ? Theme.colors.successDark : Theme.colors.textMuted,
                },
              ]}
            >
              {item.soldQty}
            </Text>
          </View>
        </View>
      </View>

      {/* Footer: Line Totals + Optional Rate Editor */}
      <View style={styles.rowFooter}>
        <View style={styles.lineTotals}>
          {item.soldQty > 0 && (
            <Text style={[styles.lineAmtText, { color: Theme.colors.successDark }]}>
              Sale: {formatCurrency(lineSaleAmt)}
            </Text>
          )}
          {item.purchasedQty > 0 && (
            <Text style={[styles.lineAmtText, { color: Theme.colors.purple }]}>
              Purch: {formatCurrency(linePurchaseAmt)}
            </Text>
          )}
          {!hasChange && (
            <Text style={styles.noChangeText}>
              Rate: {formatCurrency(item.saleRate)} · Cost: {formatCurrency(item.purchaseRate)}
            </Text>
          )}
        </View>
        <TouchableOpacity
          onPress={() => setShowRates((v) => !v)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.rateToggleBtn}
        >
          <Text style={styles.rateToggleText}>{showRates ? 'Hide Rates' : 'Rates'}</Text>
          <Ionicons
            name={showRates ? 'chevron-up' : 'chevron-down'}
            size={14}
            color={Theme.colors.primary}
          />
        </TouchableOpacity>
      </View>

      {showRates && (
        <View style={styles.ratesRow}>
          <View style={styles.rateField}>
            <Text style={styles.fieldLabel}>Sale Rate (Rs.)</Text>
            <TextInput
              style={styles.rateInput}
              keyboardType="decimal-pad"
              selectTextOnFocus
              defaultValue={String(item.saleRate)}
              onEndEditing={(e) => {
                const v = parseFloat(e.nativeEvent.text);
                onRateChange(item.itemId, 'saleRate', isNaN(v) ? 0 : Math.max(0, v));
              }}
            />
          </View>
          <View style={styles.rateField}>
            <Text style={styles.fieldLabel}>Purchase Rate (Rs.)</Text>
            <TextInput
              style={styles.rateInput}
              keyboardType="decimal-pad"
              selectTextOnFocus
              defaultValue={String(item.purchaseRate)}
              onEndEditing={(e) => {
                const v = parseFloat(e.nativeEvent.text);
                onRateChange(item.itemId, 'purchaseRate', isNaN(v) ? 0 : Math.max(0, v));
              }}
            />
          </View>
        </View>
      )}
    </View>
  );
});

export default function DailyStockClosingSheetScreen() {
  const { closingDate } = useLocalSearchParams<{ closingDate: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const qc = useQueryClient();
  const toast = useToast();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const { hasPermission } = usePermissions();

  const canCreate = hasPermission('Create', 'Sales');
  const canDelete = hasPermission('Delete', 'Sales');

  const [selectedDate, setSelectedDate] = useState<Date>(() =>
    closingDate && closingDate !== 'new' && dayjs(closingDate, 'YYYY-MM-DD', true).isValid()
      ? dayjs(closingDate, 'YYYY-MM-DD').toDate()
      : new Date()
  );
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [isExisting, setIsExisting] = useState(false);
  const [purchaseVoucherNo, setPurchaseVoucherNo] = useState<string | null>(null);
  const [saleVoucherNo, setSaleVoucherNo] = useState<string | null>(null);

  const [customerAccountId, setCustomerAccountId] = useState('');
  const [vendorAccountId, setVendorAccountId] = useState('');
  const [cashAccountId, setCashAccountId] = useState('');
  const [remarks, setRemarks] = useState('');
  const [manualSaleTotalText, setManualSaleTotalText] = useState('');
  const [manualPurchaseTotalText, setManualPurchaseTotalText] = useState('');
  const [setupExpanded, setSetupExpanded] = useState(true);

  const [rows, setRows] = useState<EditableStockRow[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebounce(searchText.trim().toLowerCase(), 180);
  const [showChangedOnly, setShowChangedOnly] = useState(false);

  // Cached master lookups
  const customersQuery = useCustomerAccountsLookup();
  const suppliersQuery = useSupplierAccountsLookup();
  const cashBanksQuery = useCashBankAccountsLookup();
  const { categories } = useItemCategoriesLookup();

  const customerOptions = useMemo(
    () => (customersQuery.data ?? []).map((c) => ({ id: c.account, title: c.title })),
    [customersQuery.data]
  );
  const vendorOptions = useMemo(
    () => (suppliersQuery.data ?? []).map((v) => ({ id: v.account, title: v.title })),
    [suppliersQuery.data]
  );
  const cashBankOptions = useMemo(
    () => (cashBanksQuery.data ?? []).map((a) => ({ id: a.account, title: a.title })),
    [cashBanksQuery.data]
  );

  const dateStr = useMemo(() => dayjs(selectedDate).format('YYYY-MM-DD'), [selectedDate]);

  useEffect(() => {
    navigation.setOptions({
      title: `Closing · ${dayjs(selectedDate).format('DD MMM YYYY')}`,
    });
  }, [navigation, selectedDate]);

  const applySheetResponse = useCallback(
    (sheet: Awaited<ReturnType<typeof dailyStockClosingService.getSheet>>) => {
      setIsExisting(Boolean(sheet.isExisting));
      setPurchaseVoucherNo(sheet.purchaseVoucherNo ?? null);
      setSaleVoucherNo(sheet.saleVoucherNo ?? null);
      setCustomerAccountId(sheet.customerAccountId || '');
      setVendorAccountId(sheet.vendorAccountId || '');
      setCashAccountId(sheet.cashAccountId || '');
      setRemarks(sheet.remarks || '');
      setManualSaleTotalText(
        sheet.enteredSaleAmount !== undefined && sheet.enteredSaleAmount !== null
          ? String(sheet.enteredSaleAmount)
          : ''
      );
      setManualPurchaseTotalText(
        sheet.enteredPurchaseAmount !== undefined && sheet.enteredPurchaseAmount !== null
          ? String(sheet.enteredPurchaseAmount)
          : ''
      );
      setRows(
        (sheet.items || []).map((item) => ({
          ...item,
          manualPurchased: item.purchasedQty > 0 && item.soldQty > 0,
        }))
      );
      if (sheet.customerAccountId && sheet.vendorAccountId) {
        setSetupExpanded(false);
      }
    },
    []
  );

  const loadSheet = useCallback(
    async (targetDateStr: string) => {
      setLoading(true);
      setLoadError(null);
      try {
        const sheet = await dailyStockClosingService.getSheet(targetDateStr);
        applySheetResponse(sheet);
      } catch (err) {
        setLoadError(extractErrorMessage(err, 'Failed to load daily stock closing sheet.'));
      } finally {
        setLoading(false);
      }
    },
    [applySheetResponse]
  );

  useEffect(() => {
    let active = true;
    dailyStockClosingService
      .getSheet(dateStr)
      .then((sheet) => {
        if (!active) return;
        setLoadError(null);
        applySheetResponse(sheet);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(extractErrorMessage(err, 'Failed to load daily stock closing sheet.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dateStr, applySheetResponse]);

  const handleClosingQtyChange = useCallback((itemId: string, closingQty: number) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.itemId !== itemId) return r;
        if (r.manualPurchased) {
          const soldQty = Math.max(0, round(r.openingQty + r.purchasedQty - closingQty, 4));
          return { ...r, closingQty, soldQty };
        }
        const diff = round(closingQty - r.openingQty, 4);
        const purchasedQty = diff > 0 ? diff : 0;
        const soldQty = diff < 0 ? Math.abs(diff) : 0;
        return { ...r, closingQty, purchasedQty, soldQty };
      })
    );
  }, []);

  const handlePurchasedQtyChange = useCallback((itemId: string, purchasedQty: number) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.itemId !== itemId) return r;
        const soldQty = Math.max(0, round(r.openingQty + purchasedQty - r.closingQty, 4));
        return {
          ...r,
          purchasedQty,
          soldQty,
          manualPurchased: purchasedQty > 0,
        };
      })
    );
  }, []);

  const handleRateChange = useCallback(
    (itemId: string, field: 'purchaseRate' | 'saleRate', rate: number) => {
      setRows((prev) => prev.map((r) => (r.itemId === itemId ? { ...r, [field]: rate } : r)));
    },
    []
  );

  const { changedCount, calculatedPurchaseTotal, calculatedSaleTotal } = useMemo(() => {
    let changed = 0;
    let purch = 0;
    let sale = 0;
    for (const r of rows) {
      if (r.purchasedQty > 0 || r.soldQty > 0) changed += 1;
      purch += round(r.purchasedQty * r.purchaseRate, 2);
      sale += round(r.soldQty * r.saleRate, 2);
    }
    return {
      changedCount: changed,
      calculatedPurchaseTotal: round(purch, 2),
      calculatedSaleTotal: round(sale, 2),
    };
  }, [rows]);

  const parsedManualSale = manualSaleTotalText.trim() !== '' ? parseFloat(manualSaleTotalText) : null;
  const parsedManualPurchase =
    manualPurchaseTotalText.trim() !== '' ? parseFloat(manualPurchaseTotalText) : null;

  const effectiveSaleTotal =
    parsedManualSale !== null && !isNaN(parsedManualSale) ? parsedManualSale : calculatedSaleTotal;
  const effectivePurchaseTotal =
    parsedManualPurchase !== null && !isNaN(parsedManualPurchase)
      ? parsedManualPurchase
      : calculatedPurchaseTotal;

  const saleVariance = round(calculatedSaleTotal - effectiveSaleTotal, 2);
  const purchaseVariance = round(effectivePurchaseTotal - calculatedPurchaseTotal, 2);

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (categoryFilter !== 'ALL' && r.categoryCode !== categoryFilter) return false;
      if (showChangedOnly && r.purchasedQty === 0 && r.soldQty === 0) return false;
      if (debouncedSearch) {
        const matchTitle = r.title?.toLowerCase().includes(debouncedSearch);
        const matchKey = r.itemKey?.toLowerCase().includes(debouncedSearch);
        const matchBarcode = r.barcode?.toLowerCase().includes(debouncedSearch);
        if (!matchTitle && !matchKey && !matchBarcode) return false;
      }
      return true;
    });
  }, [rows, categoryFilter, showChangedOnly, debouncedSearch]);

  const invalidateRelatedCaches = useCallback(() => {
    qc.invalidateQueries({ queryKey: queryKeys.lists.dailyStockClosings(tenantId) });
    qc.invalidateQueries({ queryKey: queryKeys.dashboard.all(tenantId) });
    qc.invalidateQueries({ queryKey: ['lists', tenantId, 'sales'] });
    qc.invalidateQueries({ queryKey: queryKeys.lists.purchases(tenantId) });
  }, [qc, tenantId]);

  const handleSave = useCallback(async () => {
    if (!customerAccountId) {
      setSetupExpanded(true);
      toast.warning('Please select a Customer account.');
      return;
    }
    if (!vendorAccountId) {
      setSetupExpanded(true);
      toast.warning('Please select a Vendor account.');
      return;
    }

    const changedLines = rows.filter((r) => r.purchasedQty > 0 || r.soldQty > 0);
    if (changedLines.length === 0 && !isExisting) {
      toast.warning('Enter closing stock counts or purchased quantities first.');
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSaving(true);
    try {
      const res = await dailyStockClosingService.save({
        date: dateStr,
        customerAccountId,
        vendorAccountId,
        cashAccountId: cashAccountId || null,
        reconciliationMode: 'DiscountAddLess',
        enteredSaleAmount: effectiveSaleTotal,
        enteredPurchaseAmount: effectivePurchaseTotal,
        remarks: remarks.trim() || null,
        lines: changedLines.map((l) => ({
          itemId: l.itemId,
          openingQty: l.openingQty,
          closingQty: l.closingQty,
          purchasedQty: l.purchasedQty,
          soldQty: l.soldQty,
          purchaseRate: l.purchaseRate,
          saleRate: l.saleRate,
        })),
      });

      invalidateRelatedCaches();
      const summaryParts = [
        res.saleVoucherNo ? `SL-${res.saleVoucherNo}` : null,
        res.purchaseVoucherNo ? `PU-${res.purchaseVoucherNo}` : null,
      ].filter(Boolean);

      toast.success(
        summaryParts.length > 0
          ? `Closing saved (${summaryParts.join(', ')})`
          : 'Daily stock closing saved.'
      );
      await loadSheet(dateStr);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save daily stock closing.'));
    } finally {
      setSaving(false);
    }
  }, [
    customerAccountId,
    vendorAccountId,
    cashAccountId,
    rows,
    isExisting,
    dateStr,
    effectiveSaleTotal,
    effectivePurchaseTotal,
    remarks,
    invalidateRelatedCaches,
    toast,
    loadSheet,
  ]);

  const handleDelete = useCallback(() => {
    Alert.alert(
      'Delete Daily Closing',
      `Delete the stock closing for ${dayjs(selectedDate).format('DD MMM YYYY')}? This will also remove its generated sale/purchase vouchers.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            try {
              await dailyStockClosingService.delete(dateStr);
              invalidateRelatedCaches();
              toast.success('Daily stock closing deleted.');
              router.back();
            } catch (err) {
              toast.error(extractErrorMessage(err, 'Failed to delete daily stock closing.'));
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  }, [selectedDate, dateStr, invalidateRelatedCaches, toast, router]);

  const renderRow = useCallback(
    ({ item }: { item: EditableStockRow }) => (
      <StockClosingRow
        item={item}
        onClosingQtyChange={handleClosingQtyChange}
        onPurchasedQtyChange={handlePurchasedQtyChange}
        onRateChange={handleRateChange}
      />
    ),
    [handleClosingQtyChange, handlePurchasedQtyChange, handleRateChange]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAwareContainer style={styles.container}>
        {loading ? (
          <ListRowSkeleton count={7} />
        ) : loadError ? (
          <ErrorState message={loadError} onRetry={() => loadSheet(dateStr)} />
        ) : (
          <FlatList
            data={filteredRows}
            keyExtractor={(item) => item.itemId}
            renderItem={renderRow}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={7}
            removeClippedSubviews
            ListHeaderComponent={
              <View style={styles.headerStack}>
                {/* Collapsible Accounts & Reconciliation Card */}
                <View style={styles.setupCard}>
                  <TouchableOpacity
                    style={styles.setupHeader}
                    activeOpacity={0.75}
                    onPress={() => setSetupExpanded((v) => !v)}
                  >
                    <View style={{ flex: 1 }}>
                      <View style={styles.setupTitleRow}>
                        <Text style={styles.setupTitle}>Closing Details</Text>
                        {isExisting && (
                          <View style={styles.savedPill}>
                            <Text style={styles.savedPillText}>Saved</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.setupSub} numberOfLines={1}>
                        {dayjs(selectedDate).format('ddd, DD MMM YYYY')}
                        {saleVoucherNo ? ` · SL-${saleVoucherNo}` : ''}
                        {purchaseVoucherNo ? ` · PU-${purchaseVoucherNo}` : ''}
                      </Text>
                    </View>
                    <Ionicons
                      name={setupExpanded ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color={Theme.colors.textSecondary}
                    />
                  </TouchableOpacity>

                  {setupExpanded && (
                    <View style={styles.setupBody}>
                      {/* Closing Date */}
                      <View style={styles.inputGroup}>
                        <Text style={styles.label}>Closing Date *</Text>
                        <TouchableOpacity
                          style={styles.dateBtn}
                          onPress={() => setShowDatePicker(true)}
                        >
                          <Ionicons
                            name="calendar-outline"
                            size={18}
                            color={Theme.colors.primary}
                          />
                          <Text style={styles.dateBtnText}>
                            {dayjs(selectedDate).format('DD MMM YYYY')}
                          </Text>
                        </TouchableOpacity>
                        {showDatePicker && (
                          <DateTimePicker
                            value={selectedDate}
                            mode="date"
                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            onChange={(_e, nextDate) => {
                              setShowDatePicker(false);
                              if (nextDate) {
                                setLoading(true);
                                setSelectedDate(nextDate);
                              }
                            }}
                          />
                        )}
                      </View>

                      {/* Customer & Vendor Accounts */}
                      <View style={styles.inputGroup}>
                        <Text style={styles.label}>Customer Account (Sales) *</Text>
                        <InlineSearchSelect
                          options={customerOptions}
                          value={customerAccountId}
                          onSelect={(val) => setCustomerAccountId(val)}
                          placeholder="Select customer account..."
                          compact
                        />
                      </View>

                      <View style={styles.inputGroup}>
                        <Text style={styles.label}>Vendor Account (Purchases) *</Text>
                        <InlineSearchSelect
                          options={vendorOptions}
                          value={vendorAccountId}
                          onSelect={(val) => setVendorAccountId(val)}
                          placeholder="Select vendor account..."
                          compact
                        />
                      </View>

                      <View style={styles.inputGroup}>
                        <Text style={styles.label}>Cash / Bank Account (Optional)</Text>
                        <InlineSearchSelect
                          options={cashBankOptions}
                          value={cashAccountId}
                          onSelect={(val) => setCashAccountId(val)}
                          placeholder="Select cash/bank account..."
                          clearable
                          compact
                        />
                      </View>

                      {/* Reconciliation Overrides */}
                      <View style={styles.reconRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Actual Sale Total</Text>
                          <TextInput
                            style={styles.textInput}
                            keyboardType="decimal-pad"
                            placeholder={String(calculatedSaleTotal)}
                            placeholderTextColor={Theme.colors.textMuted}
                            value={manualSaleTotalText}
                            onChangeText={setManualSaleTotalText}
                          />
                          {saleVariance !== 0 && (
                            <Text style={styles.varianceText}>
                              {saleVariance > 0 ? 'Discount: ' : 'Add: '}
                              {formatCurrency(Math.abs(saleVariance))}
                            </Text>
                          )}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.label}>Actual Purchase Total</Text>
                          <TextInput
                            style={styles.textInput}
                            keyboardType="decimal-pad"
                            placeholder={String(calculatedPurchaseTotal)}
                            placeholderTextColor={Theme.colors.textMuted}
                            value={manualPurchaseTotalText}
                            onChangeText={setManualPurchaseTotalText}
                          />
                          {purchaseVariance !== 0 && (
                            <Text style={styles.varianceText}>
                              Adj: {formatCurrency(purchaseVariance, { showSign: true })}
                            </Text>
                          )}
                        </View>
                      </View>

                      <View style={styles.inputGroup}>
                        <Text style={styles.label}>Remarks</Text>
                        <TextInput
                          style={styles.textInput}
                          placeholder="Optional closing notes..."
                          placeholderTextColor={Theme.colors.textMuted}
                          value={remarks}
                          onChangeText={setRemarks}
                        />
                      </View>
                    </View>
                  )}
                </View>

                {/* Search + Changed-Only Filter */}
                <View style={styles.filterBar}>
                  <View style={styles.searchBox}>
                    <Ionicons name="search-outline" size={18} color={Theme.colors.textMuted} />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Filter product, key, barcode..."
                      placeholderTextColor={Theme.colors.textMuted}
                      value={searchText}
                      onChangeText={setSearchText}
                      autoCorrect={false}
                    />
                    {searchText.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setSearchText('')}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="close-circle" size={18} color={Theme.colors.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>

                  <TouchableOpacity
                    style={[styles.changedChip, showChangedOnly && styles.changedChipActive]}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setShowChangedOnly((v) => !v);
                    }}
                  >
                    <Ionicons
                      name={showChangedOnly ? 'checkmark-circle' : 'filter-outline'}
                      size={15}
                      color={showChangedOnly ? Theme.colors.white : Theme.colors.primary}
                    />
                    <Text
                      style={[
                        styles.changedChipText,
                        showChangedOnly && styles.changedChipTextActive,
                      ]}
                    >
                      Changed ({changedCount})
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Category Filter Chips */}
                {categories.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.catScroll}
                  >
                    <TouchableOpacity
                      style={[styles.catChip, categoryFilter === 'ALL' && styles.catChipActive]}
                      onPress={() => setCategoryFilter('ALL')}
                    >
                      <Text
                        style={[
                          styles.catChipText,
                          categoryFilter === 'ALL' && styles.catChipTextActive,
                        ]}
                      >
                        All ({rows.length})
                      </Text>
                    </TouchableOpacity>
                    {categories.map((cat) => {
                      const active = categoryFilter === cat.code;
                      return (
                        <TouchableOpacity
                          key={cat.code}
                          style={[styles.catChip, active && styles.catChipActive]}
                          onPress={() => setCategoryFilter(cat.code)}
                        >
                          <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                            {cat.title}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            }
            ListEmptyComponent={
              <EmptyState
                icon="cube-outline"
                title="No matching items"
                subtitle={
                  showChangedOnly
                    ? 'No items have stock changes yet. Turn off "Changed" filter to count items.'
                    : 'Try clearing your search or category filter.'
                }
              />
            }
          />
        )}

        {/* Sticky Footer Summary & Save Bar */}
        {!loading && !loadError && (
          <View style={styles.footer}>
            <View style={styles.footerTotals}>
              <View style={styles.footerMetric}>
                <Text style={styles.footerLabel}>Sale Total</Text>
                <Text style={[styles.footerValue, { color: Theme.colors.success }]}>
                  {formatCurrency(effectiveSaleTotal)}
                </Text>
              </View>
              <View style={styles.footerMetric}>
                <Text style={styles.footerLabel}>Purchase Total</Text>
                <Text style={[styles.footerValue, { color: Theme.colors.purple }]}>
                  {formatCurrency(effectivePurchaseTotal)}
                </Text>
              </View>
            </View>

            <View style={styles.footerActions}>
              {isExisting && canDelete && (
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={handleDelete}
                  disabled={saving}
                  accessibilityLabel="Delete closing"
                >
                  <Ionicons name="trash-outline" size={20} color={Theme.colors.danger} />
                </TouchableOpacity>
              )}

              {canCreate && (
                <TouchableOpacity
                  style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                  onPress={handleSave}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color={Theme.colors.white} />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle-outline" size={20} color={Theme.colors.white} />
                      <Text style={styles.saveBtnText}>
                        {isExisting ? 'Update Closing' : 'Save Closing'} ({changedCount})
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      </KeyboardAwareContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  container: {
    flex: 1,
  },
  listContent: {
    padding: Theme.spacing.md,
    paddingBottom: 140,
  },
  headerStack: {
    marginBottom: 10,
  },
  setupCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    marginBottom: 12,
    overflow: 'hidden',
    ...Theme.shadows.xs,
  },
  setupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
  },
  setupTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  setupTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  savedPill: {
    backgroundColor: Theme.colors.successSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Theme.radii.round,
  },
  savedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Theme.colors.successDark,
  },
  setupSub: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  setupBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    paddingTop: 12,
    gap: 10,
  },
  inputGroup: {
    gap: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  dateBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  reconRow: {
    flexDirection: 'row',
    gap: 10,
  },
  textInput: {
    height: 42,
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingHorizontal: 12,
    fontSize: 14,
    color: Theme.colors.text,
  },
  varianceText: {
    fontSize: 11,
    fontWeight: '600',
    color: Theme.colors.warningDark,
    marginTop: 3,
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 42,
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.md,
    paddingHorizontal: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: Theme.colors.text,
    paddingVertical: 0,
  },
  changedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.primarySoft,
    borderWidth: 1,
    borderColor: Theme.colors.primaryBorder,
  },
  changedChipActive: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  changedChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.primary,
  },
  changedChipTextActive: {
    color: Theme.colors.white,
  },
  catScroll: {
    gap: 6,
    paddingVertical: 4,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Theme.radii.round,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  catChipActive: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  catChipTextActive: {
    color: Theme.colors.white,
  },
  rowCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    ...Theme.shadows.xs,
  },
  rowCardChanged: {
    borderColor: Theme.colors.primaryBorder,
    borderLeftWidth: 3.5,
    borderLeftColor: Theme.colors.primary,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 10,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  rowMeta: {
    fontSize: 12,
    color: Theme.colors.textMuted,
    marginTop: 2,
  },
  openingPill: {
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Theme.radii.md,
    minWidth: 56,
  },
  openingPillLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Theme.colors.textMuted,
    textTransform: 'uppercase',
  },
  openingPillValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  qtyRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-end',
  },
  qtyField: {
    flex: 1,
    gap: 4,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  qtyInput: {
    height: 40,
    borderRadius: Theme.radii.sm,
    backgroundColor: Theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingHorizontal: 10,
    fontSize: 15,
    fontWeight: '700',
    color: Theme.colors.text,
    textAlign: 'center',
  },
  soldBox: {
    width: 74,
    gap: 4,
  },
  soldBadge: {
    height: 40,
    borderRadius: Theme.radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soldValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  rowFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    marginTop: 10,
    paddingTop: 8,
  },
  lineTotals: {
    flexDirection: 'row',
    gap: 10,
    flex: 1,
    flexWrap: 'wrap',
  },
  lineAmtText: {
    fontSize: 12,
    fontWeight: '700',
  },
  noChangeText: {
    fontSize: 11,
    color: Theme.colors.textMuted,
  },
  rateToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  rateToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.primary,
  },
  ratesRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
  },
  rateField: {
    flex: 1,
    gap: 4,
  },
  rateInput: {
    height: 38,
    borderRadius: Theme.radii.sm,
    backgroundColor: Theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingHorizontal: 10,
    fontSize: 14,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  footer: {
    backgroundColor: Theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.border,
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: 12,
    gap: 10,
    ...Theme.shadows.md,
  },
  footerTotals: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerMetric: {
    flex: 1,
  },
  footerLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Theme.colors.textMuted,
    textTransform: 'uppercase',
  },
  footerValue: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  footerActions: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  deleteBtn: {
    width: 48,
    height: 48,
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.danger + '30',
  },
  saveBtn: {
    flex: 1,
    height: 48,
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnDisabled: {
    opacity: 0.65,
  },
  saveBtnText: {
    color: Theme.colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
