import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import dayjs from 'dayjs';
import { Theme } from '../../constants/theme';
import { useAppStore } from '../../store/appStore';
import { useDebounce } from '../../hooks/useDebounce';
import { useCashBankAccountsLookup } from '../../hooks/useMasterLookups';
import { LOOKUP_STALE_TIME, queryKeys } from '../../services/queryClient';
import { expenseService } from '../../services/expenseService';
import { PaymentDto } from '../../services/paymentService';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency } from '../../utils/numberUtils';
import { InlineSearchSelect } from '../../components/ui/InlineSearchSelect';
import { KeyboardAwareContainer } from '../../components/ui/KeyboardAwareContainer';
import { useToast } from '../../components/ui/ToastProvider';
import {
  EmptyState,
  ErrorState,
  FloatingActionButton,
  ScreenSearchBar,
} from '../../components/ui/ListPrimitives';
import { ListRowSkeleton } from '../../components/ui/Skeleton';

const PAGE_SIZE = 20;

type PeriodPreset = 'month' | 'today' | '30d';

const ExpenseCard = React.memo<{
  item: PaymentDto;
  onPress: (voucherNo: string) => void;
}>(function ExpenseCard({ item, onPress }) {
  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.75}
      onPress={() => onPress(item.voucherNo)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.voucherBadge}>
          <Text style={styles.voucherNo}>PV-{String(item.voucherNo).padStart(5, '0')}</Text>
        </View>
        <Text style={styles.date}>{dayjs(item.date).format('DD MMM YYYY')}</Text>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.narration} numberOfLines={1}>
          {item.narration || 'Expense Payment'}
        </Text>
        <Text style={styles.amount}>{formatCurrency(item.amount)}</Text>
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.infoText} numberOfLines={1}>
          {item.createdBy || 'System'} · {dayjs(item.createdOn).format('DD-MMM hh:mm A')}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={Theme.colors.textMuted} />
      </View>
    </TouchableOpacity>
  );
});

export default function ExpensesScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);

  const [period, setPeriod] = useState<PeriodPreset>('month');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery.trim().toLowerCase(), 200);

  // Record Expense modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [expDate, setExpDate] = useState<Date>(() => new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [expenseAccountId, setExpenseAccountId] = useState('');
  const [cashBankAccountId, setCashBankAccountId] = useState('');
  const [amountText, setAmountText] = useState('');
  const [payee, setPayee] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Quick Add Expense Category modal state
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatTitle, setNewCatTitle] = useState('');
  const [newCatSubId, setNewCatSubId] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  const dateRange = useMemo(() => {
    const today = dayjs().format('YYYY-MM-DD');
    if (period === 'today') return { fromDate: today, toDate: today };
    if (period === '30d') {
      return { fromDate: dayjs().subtract(29, 'day').format('YYYY-MM-DD'), toDate: today };
    }
    return { fromDate: dayjs().startOf('month').format('YYYY-MM-DD'), toDate: today };
  }, [period]);

  const cashBanksQuery = useCashBankAccountsLookup();
  const expenseItemsQuery = useQuery({
    queryKey: ['lookups', tenantId, 'expenseItems'],
    queryFn: () => expenseService.getExpenseItems(),
    staleTime: LOOKUP_STALE_TIME,
  });
  const subcategoriesQuery = useQuery({
    queryKey: ['lookups', tenantId, 'expenseSubcategories'],
    queryFn: () => expenseService.getSubcategories(),
    staleTime: LOOKUP_STALE_TIME,
  });

  const expenseOptions = useMemo(
    () => (expenseItemsQuery.data ?? []).map((e) => ({ id: e.account, title: e.title })),
    [expenseItemsQuery.data]
  );
  const cashBankOptions = useMemo(
    () => (cashBanksQuery.data ?? []).map((a) => ({ id: a.account, title: a.title })),
    [cashBanksQuery.data]
  );
  const subcategoryOptions = useMemo(
    () => (subcategoriesQuery.data ?? []).map((s) => ({ id: s.account, title: s.title })),
    [subcategoriesQuery.data]
  );

  const expensesQuery = useInfiniteQuery({
    queryKey: [...queryKeys.lists.expenses(tenantId), period],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      expenseService.getList({
        fromDate: dateRange.fromDate,
        toDate: dateRange.toDate,
        pageNumber: pageParam,
        pageSize: PAGE_SIZE,
      }),
    getNextPageParam: (lastPage, allPages) =>
      allPages.length < (lastPage.totalPages || 0) ? allPages.length + 1 : undefined,
  });

  const expenses = useMemo(() => {
    const pages = expensesQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: PaymentDto[] = [];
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
      (e) =>
        e.voucherNo.toLowerCase().includes(debouncedSearch) ||
        (e.narration && e.narration.toLowerCase().includes(debouncedSearch)) ||
        (e.createdBy && e.createdBy.toLowerCase().includes(debouncedSearch))
    );
  }, [expensesQuery.data, debouncedSearch]);

  const loadedTotal = useMemo(
    () => expenses.reduce((sum, e) => sum + (e.amount || 0), 0),
    [expenses]
  );

  const openRecordModal = useCallback(() => {
    setExpDate(new Date());
    setAmountText('');
    setPayee('');
    setRemarks('');
    if (!cashBankAccountId && cashBankOptions.length > 0) {
      const cashDefault =
        cashBankOptions.find((a) => a.title.toLowerCase().includes('cash')) || cashBankOptions[0];
      setCashBankAccountId(cashDefault.id);
    }
    setModalVisible(true);
  }, [cashBankAccountId, cashBankOptions]);

  const handleRecordExpense = useCallback(async () => {
    const amount = parseFloat(amountText);
    if (!expenseAccountId) {
      toast.warning('Select an expense category.');
      return;
    }
    if (!cashBankAccountId) {
      toast.warning('Select a cash/bank account.');
      return;
    }
    if (isNaN(amount) || amount <= 0) {
      toast.warning('Enter a valid amount greater than 0.');
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSubmitting(true);
    try {
      const voucherNo = await expenseService.recordExpense({
        date: dayjs(expDate).format('YYYY-MM-DD'),
        expenseAccountId,
        cashBankAccountId,
        amount,
        payee: payee.trim() || undefined,
        remarks: remarks.trim() || undefined,
      });

      qc.invalidateQueries({ queryKey: queryKeys.lists.expenses(tenantId) });
      qc.invalidateQueries({ queryKey: queryKeys.lists.payments(tenantId) });
      qc.invalidateQueries({ queryKey: queryKeys.dashboard.all(tenantId) });
      toast.success(`Expense saved (PV-${voucherNo})`);
      setModalVisible(false);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to record expense.'));
    } finally {
      setSubmitting(false);
    }
  }, [amountText, expenseAccountId, cashBankAccountId, expDate, payee, remarks, qc, tenantId, toast]);

  const handleCreateCategory = useCallback(async () => {
    if (!newCatTitle.trim() || !newCatSubId) {
      toast.warning('Enter a name and select a parent group.');
      return;
    }
    setCreatingCat(true);
    try {
      await expenseService.createExpenseItem(newCatTitle.trim(), newCatSubId);
      const refreshed = await expenseService.getExpenseItems();
      qc.setQueryData(['lookups', tenantId, 'expenseItems'], refreshed);
      const created = refreshed.find(
        (i) => i.title.toLowerCase() === newCatTitle.trim().toLowerCase()
      );
      if (created) setExpenseAccountId(created.account);
      setNewCatTitle('');
      setShowAddCat(false);
      toast.success('Expense category created.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to create category.'));
    } finally {
      setCreatingCat(false);
    }
  }, [newCatTitle, newCatSubId, qc, tenantId, toast]);

  const handleOpenVoucher = useCallback(
    (voucherNo: string) => router.push(`/payments/${voucherNo}`),
    [router]
  );

  const renderItem = useCallback(
    ({ item }: { item: PaymentDto }) => <ExpenseCard item={item} onPress={handleOpenVoucher} />,
    [handleOpenVoucher]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScreenSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search expense voucher or remarks..."
      />

      {/* Period Filter & Summary Strip */}
      <View style={styles.summaryStrip}>
        <View style={styles.periodChips}>
          {(
            [
              { key: 'today', label: 'Today' },
              { key: 'month', label: 'This Month' },
              { key: '30d', label: '30 Days' },
            ] as { key: PeriodPreset; label: string }[]
          ).map((p) => {
            const active = period === p.key;
            return (
              <TouchableOpacity
                key={p.key}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setPeriod(p.key);
                }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{p.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.totalPill}>{formatCurrency(loadedTotal)}</Text>
      </View>

      {expensesQuery.isPending ? (
        <ListRowSkeleton count={6} />
      ) : expensesQuery.isError && expenses.length === 0 ? (
        <ErrorState message="Could not load expenses." onRetry={() => expensesQuery.refetch()} />
      ) : (
        <FlatList
          data={expenses}
          keyExtractor={(item) => item.voucherNo}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews
          onEndReached={() => {
            if (expensesQuery.hasNextPage && !expensesQuery.isFetchingNextPage) {
              expensesQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            expensesQuery.isFetchingNextPage ? (
              <ActivityIndicator style={{ marginVertical: 16 }} color={Theme.colors.primary} />
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={expensesQuery.isRefetching && !expensesQuery.isFetchingNextPage}
              onRefresh={() => {
                expensesQuery.refetch();
              }}
              tintColor={Theme.colors.primary}
              colors={[Theme.colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title="No expenses found"
              subtitle="Tap + below to record a daily shop expense."
            />
          }
        />
      )}

      <FloatingActionButton accessibilityLabel="Record new expense" onPress={openRecordModal} />

      {/* Record Expense Bottom-Sheet Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <KeyboardAwareContainer style={styles.modalSheetWrap}>
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Record Expense</Text>
                <TouchableOpacity
                  onPress={() => setModalVisible(false)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={22} color={Theme.colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
              >
                {/* Date */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Date *</Text>
                  <TouchableOpacity
                    style={styles.dateBtn}
                    onPress={() => setShowDatePicker(true)}
                  >
                    <Ionicons name="calendar-outline" size={18} color={Theme.colors.primary} />
                    <Text style={styles.dateBtnText}>{dayjs(expDate).format('DD MMM YYYY')}</Text>
                  </TouchableOpacity>
                  {showDatePicker && (
                    <DateTimePicker
                      value={expDate}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      onChange={(_e, d) => {
                        setShowDatePicker(false);
                        if (d) setExpDate(d);
                      }}
                    />
                  )}
                </View>

                {/* Expense Category */}
                <View style={styles.inputGroup}>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>Expense Category *</Text>
                    <TouchableOpacity
                      onPress={() => {
                        if (!newCatSubId && subcategoryOptions.length > 0) {
                          setNewCatSubId(subcategoryOptions[0].id);
                        }
                        setShowAddCat((v) => !v);
                      }}
                    >
                      <Text style={styles.linkText}>
                        {showAddCat ? 'Cancel New' : '+ New Category'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {showAddCat ? (
                    <View style={styles.inlineAddBox}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="e.g. Shop Electricity, Staff Tea..."
                        placeholderTextColor={Theme.colors.textMuted}
                        value={newCatTitle}
                        onChangeText={setNewCatTitle}
                      />
                      <InlineSearchSelect
                        options={subcategoryOptions}
                        value={newCatSubId}
                        onSelect={setNewCatSubId}
                        placeholder="Select expense group..."
                        compact
                      />
                      <TouchableOpacity
                        style={styles.inlineSaveBtn}
                        onPress={handleCreateCategory}
                        disabled={creatingCat}
                      >
                        {creatingCat ? (
                          <ActivityIndicator size="small" color={Theme.colors.white} />
                        ) : (
                          <Text style={styles.inlineSaveBtnText}>Create Category</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <InlineSearchSelect
                      options={expenseOptions}
                      value={expenseAccountId}
                      onSelect={setExpenseAccountId}
                      placeholder="Select expense category..."
                      compact
                    />
                  )}
                </View>

                {/* Paid From Account */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Paid From (Cash / Bank) *</Text>
                  <InlineSearchSelect
                    options={cashBankOptions}
                    value={cashBankAccountId}
                    onSelect={setCashBankAccountId}
                    placeholder="Select cash or bank account..."
                    compact
                  />
                </View>

                {/* Amount */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Amount (Rs.) *</Text>
                  <TextInput
                    style={[styles.textInput, styles.amountInput]}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={Theme.colors.textMuted}
                    value={amountText}
                    onChangeText={setAmountText}
                  />
                </View>

                {/* Payee & Remarks */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Paid To (Optional)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Vendor, utility company, or person..."
                    placeholderTextColor={Theme.colors.textMuted}
                    value={payee}
                    onChangeText={setPayee}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Remarks (Optional)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Notes about this expense..."
                    placeholderTextColor={Theme.colors.textMuted}
                    value={remarks}
                    onChangeText={setRemarks}
                  />
                </View>

                <TouchableOpacity
                  style={[styles.submitBtn, submitting && { opacity: 0.65 }]}
                  onPress={handleRecordExpense}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color={Theme.colors.white} />
                  ) : (
                    <Text style={styles.submitBtnText}>Save Expense</Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAwareContainer>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: 10,
    backgroundColor: Theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.borderSubtle,
  },
  periodChips: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.radii.round,
    backgroundColor: Theme.colors.surfaceMuted,
  },
  chipActive: {
    backgroundColor: Theme.colors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  chipTextActive: {
    color: Theme.colors.white,
  },
  totalPill: {
    fontSize: 14,
    fontWeight: '700',
    color: Theme.colors.danger,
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
  voucherBadge: {
    backgroundColor: Theme.colors.dangerSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.radii.xs,
  },
  voucherNo: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.dangerDark,
  },
  date: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    fontWeight: '500',
  },
  cardBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
  },
  narration: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.colors.text,
    flex: 1,
  },
  amount: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.colors.danger,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    paddingTop: 8,
  },
  infoText: {
    fontSize: 11,
    color: Theme.colors.textMuted,
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: Theme.colors.glassDark,
    justifyContent: 'flex-end',
  },
  modalSheetWrap: {
    maxHeight: '88%',
  },
  modalSheet: {
    backgroundColor: Theme.colors.surface,
    borderTopLeftRadius: Theme.radii.xl,
    borderTopRightRadius: Theme.radii.xl,
    padding: Theme.spacing.lg,
    maxHeight: '100%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  inputGroup: {
    gap: 5,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.primary,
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
    fontSize: 15,
    color: Theme.colors.text,
  },
  amountInput: {
    fontSize: 18,
    fontWeight: '700',
    color: Theme.colors.danger,
  },
  inlineAddBox: {
    backgroundColor: Theme.colors.surfaceMuted,
    padding: 10,
    borderRadius: Theme.radii.md,
    gap: 8,
  },
  inlineSaveBtn: {
    height: 40,
    borderRadius: Theme.radii.sm,
    backgroundColor: Theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineSaveBtnText: {
    color: Theme.colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  submitBtn: {
    height: 48,
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  submitBtnText: {
    color: Theme.colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
