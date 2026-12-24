import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import dayjs from 'dayjs';
import { Theme } from '../../constants/theme';
import { useAppStore } from '../../store/appStore';
import {
  useCustomerAccountsLookup,
  useItemsLookup,
  useNarrationsLookup,
  useSupplierAccountsLookup,
} from '../../hooks/useMasterLookups';
import { queryKeys } from '../../services/queryClient';
import { saleReturnService } from '../../services/saleReturnService';
import { purchaseReturnService } from '../../services/purchaseReturnService';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, round } from '../../utils/numberUtils';
import { InlineSearchSelect } from '../ui/InlineSearchSelect';
import { KeyboardAwareContainer } from '../ui/KeyboardAwareContainer';
import { useToast } from '../ui/ToastProvider';

interface EditableReturnLine {
  key: string;
  itemId: string;
  unit: string | null;
  qty: string;
  rate: string;
  adjustment: string; // discount for sale return, addLess for purchase return
}

interface ReturnVoucherFormProps {
  kind: 'sale' | 'purchase';
  voucherNo?: string;
}

export const ReturnVoucherForm: React.FC<ReturnVoucherFormProps> = ({ kind, voucherNo }) => {
  const isSale = kind === 'sale';
  const isEdit = Boolean(voucherNo && voucherNo !== 'new');
  const router = useRouter();
  const navigation = useNavigation();
  const qc = useQueryClient();
  const toast = useToast();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  const [date, setDate] = useState<Date>(() => new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [narration, setNarration] = useState('');
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<EditableReturnLine[]>([]);

  // Cached lookups
  const customersQuery = useCustomerAccountsLookup(isSale);
  const suppliersQuery = useSupplierAccountsLookup(!isSale);
  const { items, itemsById } = useItemsLookup({ includeLastPurchaseRate: !isSale });
  const narrationsQuery = useNarrationsLookup();

  const partyOptions = useMemo(() => {
    const list = isSale ? customersQuery.data ?? [] : suppliersQuery.data ?? [];
    return list.map((p) => ({ id: p.account, title: p.title }));
  }, [isSale, customersQuery.data, suppliersQuery.data]);

  const itemOptions = useMemo(
    () =>
      items.map((i) => ({
        id: i.id,
        title: i.title,
        subtitle: `${i.itemKey || i.id} · ${formatCurrency(isSale ? i.priRate : i.lastPurchaseRate ?? i.costRate ?? i.priRate)}`,
      })),
    [items, isSale]
  );

  const narrationOptions = useMemo(
    () => (narrationsQuery.data ?? []).map((n) => ({ id: n.code, title: n.title })),
    [narrationsQuery.data]
  );

  useEffect(() => {
    const prefix = isSale ? 'SR' : 'PR';
    navigation.setOptions({
      title: isEdit
        ? `${prefix}-${String(voucherNo).padStart(5, '0')}`
        : isSale
        ? 'New Sale Return'
        : 'New Purchase Return',
    });
  }, [navigation, isEdit, isSale, voucherNo]);

  useEffect(() => {
    if (!isEdit || !voucherNo) return;
    let active = true;
    const loader = isSale
      ? saleReturnService.getDetail(voucherNo)
      : purchaseReturnService.getDetail(voucherNo);

    loader
      .then((detailLines) => {
        if (!active || !detailLines || detailLines.length === 0) return;
        const first: any = detailLines[0];
        if (first.date) setDate(dayjs(first.date).toDate());
        setAccountId(first.accountId || '');
        setNarration(first.narrationId || '');
        setDescription(first.description || '');
        setLines(
          detailLines.map((l: any, idx: number) => ({
            key: `${l.seq || idx}_${l.itemId}`,
            itemId: String(l.itemId),
            unit: l.unit ?? null,
            qty: String(l.qty ?? 1),
            rate: String(l.rate ?? 0),
            adjustment: String(isSale ? l.discount ?? 0 : l.addLess ?? 0),
          }))
        );
      })
      .catch((err) => {
        if (active) toast.error(extractErrorMessage(err, 'Failed to load return voucher.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isEdit, isSale, voucherNo, toast]);

  const handleAddLine = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    setLines((prev) => [
      ...prev,
      {
        key: `${Date.now()}_${Math.random()}`,
        itemId: '',
        unit: null,
        qty: '1',
        rate: '0',
        adjustment: '0',
      },
    ]);
  }, []);

  const handleSelectItem = useCallback(
    (lineKey: string, itemId: string) => {
      const found = itemsById.get(itemId);
      const defaultRate = isSale
        ? found?.priRate ?? 0
        : found?.lastPurchaseRate ?? found?.costRate ?? found?.priRate ?? 0;
      setLines((prev) =>
        prev.map((l) =>
          l.key === lineKey
            ? {
                ...l,
                itemId,
                unit: found?.defaultUnit || found?.primaryUnit || null,
                rate: String(defaultRate),
              }
            : l
        )
      );
    },
    [itemsById, isSale]
  );

  const handleUpdateLineField = useCallback(
    (lineKey: string, field: 'qty' | 'rate' | 'adjustment', value: string) => {
      setLines((prev) => prev.map((l) => (l.key === lineKey ? { ...l, [field]: value } : l)));
    },
    []
  );

  const handleRemoveLine = useCallback((lineKey: string) => {
    Haptics.selectionAsync().catch(() => {});
    setLines((prev) => prev.filter((l) => l.key !== lineKey));
  }, []);

  const { totalQty, netTotal } = useMemo(() => {
    let q = 0;
    let total = 0;
    for (const l of lines) {
      const qty = parseFloat(l.qty) || 0;
      const rate = parseFloat(l.rate) || 0;
      const adj = parseFloat(l.adjustment) || 0;
      q += qty;
      total += isSale ? qty * rate - adj : qty * rate + adj;
    }
    return { totalQty: round(q, 3), netTotal: round(total, 2) };
  }, [lines, isSale]);

  const invalidateCaches = useCallback(() => {
    qc.invalidateQueries({
      queryKey: isSale
        ? queryKeys.lists.saleReturns(tenantId)
        : queryKeys.lists.purchaseReturns(tenantId),
    });
    qc.invalidateQueries({ queryKey: queryKeys.dashboard.all(tenantId) });
    qc.invalidateQueries({ queryKey: queryKeys.khata.all(tenantId) });
  }, [isSale, qc, tenantId]);

  const handleSave = useCallback(async () => {
    if (!accountId) {
      toast.warning(`Please select a ${isSale ? 'customer' : 'supplier'}.`);
      return;
    }
    const validLines = lines.filter((l) => l.itemId && (parseFloat(l.qty) || 0) > 0);
    if (validLines.length === 0) {
      toast.warning('Add at least one item with quantity greater than 0.');
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSaving(true);
    try {
      const dateStr = dayjs(date).format('YYYY-MM-DD');
      if (isSale) {
        const payload = {
          date: dateStr,
          account: accountId,
          narration: narration || undefined,
          description: description.trim() || undefined,
          lines: validLines.map((l, idx) => ({
            seq: idx + 1,
            itemId: l.itemId,
            unit: l.unit,
            qty: parseFloat(l.qty) || 0,
            rate: parseFloat(l.rate) || 0,
            discount: parseFloat(l.adjustment) || 0,
          })),
        };
        if (isEdit && voucherNo) {
          await saleReturnService.update(voucherNo, payload);
        } else {
          await saleReturnService.create(payload);
        }
      } else {
        const payload = {
          date: dateStr,
          account: accountId,
          narration: narration || undefined,
          description: description.trim() || undefined,
          lines: validLines.map((l, idx) => ({
            seq: idx + 1,
            itemId: l.itemId,
            unit: l.unit,
            qty: parseFloat(l.qty) || 0,
            rate: parseFloat(l.rate) || 0,
            addLess: parseFloat(l.adjustment) || 0,
          })),
        };
        if (isEdit && voucherNo) {
          await purchaseReturnService.update(voucherNo, payload);
        } else {
          await purchaseReturnService.create(payload);
        }
      }

      invalidateCaches();
      toast.success(
        `${isSale ? 'Sale' : 'Purchase'} return ${isEdit ? 'updated' : 'saved'} successfully.`
      );
      router.back();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save return voucher.'));
    } finally {
      setSaving(false);
    }
  }, [
    accountId,
    isSale,
    lines,
    date,
    narration,
    description,
    isEdit,
    voucherNo,
    invalidateCaches,
    toast,
    router,
  ]);

  const handleDelete = useCallback(() => {
    if (!isEdit || !voucherNo) return;
    Alert.alert(
      `Delete ${isSale ? 'Sale' : 'Purchase'} Return`,
      'Are you sure you want to delete this return voucher?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            try {
              if (isSale) {
                await saleReturnService.delete(voucherNo);
              } else {
                await purchaseReturnService.delete(voucherNo);
              }
              invalidateCaches();
              toast.success('Return voucher deleted.');
              router.back();
            } catch (err) {
              toast.error(extractErrorMessage(err, 'Failed to delete return voucher.'));
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  }, [isEdit, voucherNo, isSale, invalidateCaches, toast, router]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Theme.colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAwareContainer style={styles.container}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Master Details */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Voucher Details</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Date *</Text>
              <TouchableOpacity
                style={styles.dateBtn}
                onPress={() => setShowDatePicker(true)}
              >
                <Ionicons name="calendar-outline" size={18} color={Theme.colors.primary} />
                <Text style={styles.dateBtnText}>{dayjs(date).format('DD MMM YYYY')}</Text>
              </TouchableOpacity>
              {showDatePicker && (
                <DateTimePicker
                  value={date}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(_e, d) => {
                    setShowDatePicker(false);
                    if (d) setDate(d);
                  }}
                />
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>{isSale ? 'Customer *' : 'Supplier *'}</Text>
              <InlineSearchSelect
                options={partyOptions}
                value={accountId}
                onSelect={setAccountId}
                placeholder={`Select ${isSale ? 'customer' : 'supplier'}...`}
                compact
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Narration (Optional)</Text>
              <InlineSearchSelect
                options={narrationOptions}
                value={narration}
                onSelect={setNarration}
                placeholder="Select narration..."
                clearable
                compact
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Remarks (Optional)</Text>
              <TextInput
                style={styles.textInput}
                placeholder="Reason for return or notes..."
                placeholderTextColor={Theme.colors.textMuted}
                value={description}
                onChangeText={setDescription}
              />
            </View>
          </View>

          {/* Returned Items */}
          <View style={styles.card}>
            <View style={styles.linesHeader}>
              <Text style={styles.sectionTitle}>Returned Items ({lines.length})</Text>
              <TouchableOpacity style={styles.addItemBtn} onPress={handleAddLine}>
                <Ionicons name="add" size={16} color={Theme.colors.white} />
                <Text style={styles.addItemBtnText}>Add Item</Text>
              </TouchableOpacity>
            </View>

            {lines.length === 0 ? (
              <TouchableOpacity style={styles.emptyLinesBtn} onPress={handleAddLine}>
                <Ionicons name="cube-outline" size={28} color={Theme.colors.textMuted} />
                <Text style={styles.emptyLinesText}>Tap to add a returned item</Text>
              </TouchableOpacity>
            ) : (
              lines.map((line, index) => {
                const qty = parseFloat(line.qty) || 0;
                const rate = parseFloat(line.rate) || 0;
                const adj = parseFloat(line.adjustment) || 0;
                const lineNet = round(isSale ? qty * rate - adj : qty * rate + adj, 2);

                return (
                  <View key={line.key} style={styles.lineBox}>
                    <View style={styles.lineTopRow}>
                      <Text style={styles.lineIndex}>Item #{index + 1}</Text>
                      <TouchableOpacity
                        onPress={() => handleRemoveLine(line.key)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons name="trash-outline" size={18} color={Theme.colors.danger} />
                      </TouchableOpacity>
                    </View>

                    <InlineSearchSelect
                      options={itemOptions}
                      value={line.itemId}
                      onSelect={(id) => handleSelectItem(line.key, id)}
                      placeholder="Search & select item..."
                      compact
                    />

                    <View style={styles.lineNumbersRow}>
                      <View style={styles.numField}>
                        <Text style={styles.smallLabel}>Qty</Text>
                        <TextInput
                          style={styles.numInput}
                          keyboardType="decimal-pad"
                          value={line.qty}
                          onChangeText={(v) => handleUpdateLineField(line.key, 'qty', v)}
                        />
                      </View>
                      <View style={styles.numField}>
                        <Text style={styles.smallLabel}>Rate</Text>
                        <TextInput
                          style={styles.numInput}
                          keyboardType="decimal-pad"
                          value={line.rate}
                          onChangeText={(v) => handleUpdateLineField(line.key, 'rate', v)}
                        />
                      </View>
                      <View style={styles.numField}>
                        <Text style={styles.smallLabel}>{isSale ? 'Discount' : 'Add/Less'}</Text>
                        <TextInput
                          style={styles.numInput}
                          keyboardType="decimal-pad"
                          value={line.adjustment}
                          onChangeText={(v) => handleUpdateLineField(line.key, 'adjustment', v)}
                        />
                      </View>
                    </View>

                    <View style={styles.lineFooter}>
                      <Text style={styles.lineNetLabel}>Line Total</Text>
                      <Text style={styles.lineNetValue}>{formatCurrency(lineNet)}</Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </ScrollView>

        {/* Sticky Footer */}
        <View style={styles.footer}>
          <View style={styles.footerSummary}>
            <Text style={styles.footerMeta}>Qty: {totalQty}</Text>
            <Text style={styles.footerTotal}>{formatCurrency(netTotal)}</Text>
          </View>
          <View style={styles.footerActions}>
            {isEdit && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={handleDelete}
                disabled={saving}
                accessibilityLabel="Delete return voucher"
              >
                <Ionicons name="trash-outline" size={20} color={Theme.colors.danger} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.65 }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={Theme.colors.white} />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={20} color={Theme.colors.white} />
                  <Text style={styles.saveBtnText}>
                    {isEdit ? 'Update Return' : 'Save Return'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAwareContainer>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Theme.colors.background,
  },
  scrollContent: {
    padding: Theme.spacing.md,
    paddingBottom: 120,
    gap: 12,
  },
  card: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    gap: 12,
    ...Theme.shadows.xs,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  inputGroup: {
    gap: 5,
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
  textInput: {
    height: 44,
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingHorizontal: 12,
    fontSize: 14,
    color: Theme.colors.text,
  },
  linesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Theme.radii.round,
  },
  addItemBtnText: {
    color: Theme.colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyLinesBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    borderRadius: Theme.radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Theme.colors.borderStrong,
    gap: 6,
  },
  emptyLinesText: {
    fontSize: 13,
    color: Theme.colors.textSecondary,
    fontWeight: '500',
  },
  lineBox: {
    backgroundColor: Theme.colors.surfaceSubtle,
    borderRadius: Theme.radii.md,
    padding: 12,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    gap: 10,
  },
  lineTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lineIndex: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.textSecondary,
  },
  lineNumbersRow: {
    flexDirection: 'row',
    gap: 8,
  },
  numField: {
    flex: 1,
    gap: 4,
  },
  smallLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Theme.colors.textMuted,
  },
  numInput: {
    height: 40,
    borderRadius: Theme.radii.sm,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingHorizontal: 10,
    fontSize: 14,
    fontWeight: '600',
    color: Theme.colors.text,
    textAlign: 'center',
  },
  lineFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    paddingTop: 8,
  },
  lineNetLabel: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    fontWeight: '500',
  },
  lineNetValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Theme.colors.primary,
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
  footerSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerMeta: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  footerTotal: {
    fontSize: 18,
    fontWeight: '700',
    color: Theme.colors.primary,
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
  saveBtnText: {
    color: Theme.colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
