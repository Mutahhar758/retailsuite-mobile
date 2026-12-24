import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COA_PREFIXES } from '../../constants/chartOfAccountConstants';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Theme } from '../../constants/theme';
import { extractErrorMessage } from '../../services/api';
import { receiptService } from '../../services/receiptService';
import { chartOfAccountService, ChartOfAccountHeadDto } from '../../services/chartOfAccountService';
import { narrationService, NarrationDto } from '../../services/narrationService';
import { reportService } from '../../services/reportService';
import { supplyOrderService, SupplyOrder } from '../../services/supplyOrderService';
import { KeyboardAwareContainer } from '../../components/ui/KeyboardAwareContainer';
import { useDebounce } from '../../hooks/useDebounce';
import { formatCurrency } from '../../utils/numberUtils';
import { LOOKUP_STALE_TIME, queryClient, queryKeys } from '../../services/queryClient';
import { useAppStore } from '../../store/appStore';
import dayjs from 'dayjs';

interface CustomerBalanceItem {
  accountId: string;
  name: string;
  balance: number;
  paymentAmount: number;
  selected: boolean;
}

const BulkReceiptCustomerRow = React.memo<{
  item: CustomerBalanceItem;
  onToggle: (accountId: string) => void;
  onAmountChange: (accountId: string, val: string) => void;
}>(function BulkReceiptCustomerRow({ item, onToggle, onAmountChange }) {
  return (
  <View style={[styles.customerCard, item.selected && styles.customerCardSelected]}>
    <TouchableOpacity
      style={styles.checkboxContainer}
      onPress={() => onToggle(item.accountId)}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <Ionicons
        name={item.selected ? 'checkbox' : 'square-outline'}
        size={24}
        color={item.selected ? Theme.colors.primary : Theme.colors.border}
      />
    </TouchableOpacity>

    <View style={styles.customerInfo}>
      <Text style={styles.customerName} numberOfLines={1}>
        {item.name}
      </Text>
      <Text style={styles.customerCode}>{item.accountId}</Text>
      <Text style={styles.customerBalance}>Owes: {formatCurrency(item.balance)}</Text>
    </View>

    <View style={styles.amountInputContainer}>
      <Text style={styles.amountInputLabel}>Paid Amount</Text>
      <TextInput
        style={[styles.amountInput, !item.selected && styles.amountInputDisabled]}
        keyboardType="numeric"
        editable={item.selected}
        placeholder={item.balance.toString()}
        placeholderTextColor={Theme.colors.textSecondary}
        value={item.paymentAmount.toString()}
        onChangeText={(val) => onAmountChange(item.accountId, val)}
      />
    </View>
  </View>
  );
});

export default function BulkReceiptScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [fetchingBalances, setFetchingBalances] = useState(false);
  const [saving, setSaving] = useState(false);

  // Lookups
  const [cashBankAccounts, setCashBankAccounts] = useState<ChartOfAccountHeadDto[]>([]);
  const [narrations, setNarrations] = useState<NarrationDto[]>([]);
  const [customerAccounts, setCustomerAccounts] = useState<ChartOfAccountHeadDto[]>([]);
  const [supplyOrders, setSupplyOrders] = useState<SupplyOrder[]>([]);

  // Form State
  const [date, setDate] = useState(new Date());
  const [billingDate, setBillingDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [monthModalVisible, setMonthModalVisible] = useState(false);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [cashBankAccount, setCashBankAccount] = useState('');
  const [narration, setNarration] = useState('');
  const [remarks, setRemarks] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState<number | 'ALL'>('ALL');
  const [selectedProfileDetails, setSelectedProfileDetails] = useState<SupplyOrder | null>(null);

  // Customer Balances State
  const [customers, setCustomers] = useState<CustomerBalanceItem[]>([]);

  // Searchable Modal State
  const [selectModalVisible, setSelectModalVisible] = useState(false);
  const [selectModalType, setSelectModalType] = useState<'cashBank' | 'narration' | 'profile'>('cashBank');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchBalances = async (targetDate: Date, accountsList: ChartOfAccountHeadDto[]) => {
    setFetchingBalances(true);
    try {
      const toDateStr = dayjs(targetDate).endOf('month').format('YYYY-MM-DD');
      // Fetch balances from balance-detail for Customer parent account
      const balanceData = await reportService.getBalanceDetail({
        account: COA_PREFIXES.CUSTOMERS,
        toDate: toDateStr
      });

      // O(1) Map lookup instead of O(N*M) accountsList.find()
      const accountByNormalizedTitle = new Map<string, ChartOfAccountHeadDto>();
      for (const acc of accountsList) {
        accountByNormalizedTitle.set(acc.title.trim().toLowerCase(), acc);
      }

      const mappedCustomers: CustomerBalanceItem[] = [];
      for (const b of balanceData) {
        const match = accountByNormalizedTitle.get(b.account.trim().toLowerCase());
        if (match && b.balance > 0) {
          mappedCustomers.push({
            accountId: match.account,
            name: match.title,
            balance: b.balance,
            paymentAmount: b.balance,
            selected: false,
          });
        }
      }

      // Sort by customer name
      mappedCustomers.sort((a, b) => a.name.localeCompare(b.name));
      setCustomers(mappedCustomers);
      setSelectedProfileId('ALL');
      setSelectedProfileDetails(null);
    } catch (error) {
      console.error('Failed to fetch customer balances', error);
      Alert.alert('Error', 'Failed to fetch customer balances for the selected month.');
    } finally {
      setFetchingBalances(false);
    }
  };

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const tenantId = useAppStore.getState().currentTenantIdentifier;
        const [cbAccs, narrs, custAccs, orders] = await Promise.all([
          queryClient.fetchQuery({
            queryKey: queryKeys.lookups.cashBankAccounts(tenantId),
            queryFn: () => chartOfAccountService.getCashBankAccounts(),
            staleTime: LOOKUP_STALE_TIME,
          }),
          queryClient.fetchQuery({
            queryKey: queryKeys.lookups.narrations(tenantId),
            queryFn: () => narrationService.getActiveNarrationsLookup(),
            staleTime: LOOKUP_STALE_TIME,
          }),
          queryClient.fetchQuery({
            queryKey: queryKeys.lookups.customerAccounts(tenantId),
            queryFn: () => chartOfAccountService.getCustomerAccounts(),
            staleTime: LOOKUP_STALE_TIME,
          }),
          supplyOrderService.getList(),
        ]);
        setCashBankAccounts(cbAccs || []);
        setNarrations(narrs || []);
        setCustomerAccounts(custAccs || []);
        setSupplyOrders(orders || []);

        if (cbAccs && cbAccs.length > 0) {
          setCashBankAccount(cbAccs[0].account);
        }

        setLoading(false);
        fetchBalances(billingDate, custAccs || []);
      } catch {
        Alert.alert('Error', 'Failed to load form lookup data.');
        setLoading(false);
      }
    };
    loadInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBillingDateChange = (newDate: Date) => {
    setBillingDate(newDate);
    fetchBalances(newDate, customerAccounts);
  };

  const fetchProfileDetails = async (profileId: number) => {
    setFetchingBalances(true);
    try {
      const details = await supplyOrderService.getById(profileId);
      setSelectedProfileDetails(details);
    } catch (error) {
      console.error('Failed to load profile details', error);
      Alert.alert('Error', 'Failed to load details for the selected profile.');
      setSelectedProfileId('ALL');
      setSelectedProfileDetails(null);
    } finally {
      setFetchingBalances(false);
    }
  };

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const tenantId = useAppStore.getState().currentTenantIdentifier;
        const [cbAccs, narrs, custAccs, orders] = await Promise.all([
          queryClient.fetchQuery({
            queryKey: queryKeys.lookups.cashBankAccounts(tenantId),
            queryFn: () => chartOfAccountService.getCashBankAccounts(),
            staleTime: LOOKUP_STALE_TIME,
          }),
          queryClient.fetchQuery({
            queryKey: queryKeys.lookups.narrations(tenantId),
            queryFn: () => narrationService.getActiveNarrationsLookup(),
            staleTime: LOOKUP_STALE_TIME,
          }),
          queryClient.fetchQuery({
            queryKey: queryKeys.lookups.customerAccounts(tenantId),
            queryFn: () => chartOfAccountService.getCustomerAccounts(),
            staleTime: LOOKUP_STALE_TIME,
          }),
          supplyOrderService.getList(),
        ]);
        setCashBankAccounts(cbAccs || []);
        setNarrations(narrs || []);
        setCustomerAccounts(custAccs || []);
        setSupplyOrders(orders || []);

        if (cbAccs && cbAccs.length > 0) {
          setCashBankAccount(cbAccs[0].account);
        }

        setLoading(false);
        fetchBalances(billingDate, custAccs || []);
      } catch {
        Alert.alert('Error', 'Failed to load form lookup data.');
        setLoading(false);
      }
    };
    loadInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredCustomers = useMemo(() => {
    if (selectedProfileId === 'ALL') {
      return customers;
    }
    if (!selectedProfileDetails || !selectedProfileDetails.details) {
      return [];
    }
    // Map customerId -> sortOrder/index for quick ordering
    const customerOrderMap = new Map<string, number>();
    selectedProfileDetails.details.forEach((d, index) => {
      customerOrderMap.set(d.customerId, typeof d.sortOrder === 'number' ? d.sortOrder : index);
    });

    return customers
      .filter(c => customerOrderMap.has(c.accountId))
      .sort((a, b) => {
        const orderA = customerOrderMap.get(a.accountId) ?? 0;
        const orderB = customerOrderMap.get(b.accountId) ?? 0;
        return orderA - orderB;
      });
  }, [customers, selectedProfileId, selectedProfileDetails]);

  const isAllVisibleSelected = useMemo(() => {
    return filteredCustomers.length > 0 && filteredCustomers.every(c => c.selected);
  }, [filteredCustomers]);

  const toggleSelectCustomer = useCallback((accountId: string) => {
    setCustomers((prev) =>
      prev.map((c) => (c.accountId === accountId ? { ...c, selected: !c.selected } : c))
    );
  }, []);

  const handlePaymentAmountChange = useCallback((accountId: string, val: string) => {
    const num = parseFloat(val) || 0;
    setCustomers((prev) =>
      prev.map((c) => (c.accountId === accountId ? { ...c, paymentAmount: num } : c))
    );
  }, []);

  const handleSelectAll = () => {
    const nextState = !isAllVisibleSelected;
    const visibleIds = new Set(filteredCustomers.map(c => c.accountId));
    setCustomers(prev => prev.map(c => {
      if (visibleIds.has(c.accountId)) {
        return { ...c, selected: nextState };
      }
      return c;
    }));
  };

  const openSelectModal = (type: 'cashBank' | 'narration' | 'profile') => {
    setSelectModalType(type);
    setSearchQuery('');
    setSelectModalVisible(true);
  };

  const handleSelect = (val: any) => {
    if (selectModalType === 'cashBank') {
      setCashBankAccount(val);
    } else if (selectModalType === 'narration') {
      setNarration(val);
    } else if (selectModalType === 'profile') {
      setSelectedProfileId(val);
      if (val !== 'ALL') {
        fetchProfileDetails(val);
      } else {
        setSelectedProfileDetails(null);
      }
    }
    setSelectModalVisible(false);
  };

  const handleSaveBulkReceipt = async () => {
    if (!cashBankAccount) {
      Alert.alert('Validation Error', 'Cash/Bank Account is required.');
      return;
    }

    const selectedCustomers = customers.filter(c => c.selected && c.paymentAmount > 0);
    if (selectedCustomers.length === 0) {
      Alert.alert('Validation Error', 'Please select at least one customer with a valid payment amount.');
      return;
    }

    setSaving(true);
    try {
      const billingMonthStr = dayjs(billingDate).format('MMM-YYYY');
      const baseNarration = remarks.trim() || `Monthly Bill Collection for ${billingMonthStr}`;
      
      // Map selected customers to multi-line voucher lines
      const lines = selectedCustomers.map((c, i) => ({
        seq: i + 1,
        account: c.accountId,
        amount: c.paymentAmount,
        remarks: `Receipt as of billing month ${billingMonthStr}`
      }));

      const request = {
        date: dayjs(date).format('YYYY-MM-DD'),
        cashBankAccount,
        narration: narration || undefined,
        lines: lines
      };

      // Create Receipt Voucher
      await receiptService.create(request);

      Alert.alert(
        'Success', 
        `Receipt Voucher created successfully for ${selectedCustomers.length} customers.`, 
        [{ text: 'OK', onPress: () => router.back() }]
      );
    } catch (error: any) {
      console.error('Failed to save bulk receipt:', error?.response?.data || error);
      Alert.alert('Error', extractErrorMessage(error, 'Failed to save bulk receipt voucher.'));
    } finally {
      setSaving(false);
    }
  };

  const debouncedModalSearch = useDebounce(searchQuery.trim().toLowerCase(), 180);

  const { selectedCustomersCount, totalReceiptAmount } = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const c of customers) {
      if (c.selected) {
        count += 1;
        total += c.paymentAmount || 0;
      }
    }
    return { selectedCustomersCount: count, totalReceiptAmount: total };
  }, [customers]);

  const renderCustomerRow = useCallback(
    ({ item }: { item: CustomerBalanceItem }) => (
      <BulkReceiptCustomerRow
        item={item}
        onToggle={toggleSelectCustomer}
        onAmountChange={handlePaymentAmountChange}
      />
    ),
    [toggleSelectCustomer, handlePaymentAmountChange]
  );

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
        <FlatList
          data={fetchingBalances ? [] : filteredCustomers}
          keyExtractor={(item) => item.accountId}
          renderItem={renderCustomerRow}
          style={styles.scrollView}
          contentContainerStyle={[styles.content, { paddingBottom: 120 }]}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews
          ListHeaderComponent={
            <>
              {/* Master Details Section */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Bulk Details</Text>
                
                <View style={styles.row}>
                  {/* Receipt Date Picker */}
                  <View style={[styles.inputGroup, { flex: 1, marginRight: Theme.spacing.xs }]}>
                    <Text style={styles.label}>Receipt Date *</Text>
                    <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowDatePicker(true)}>
                      <Text style={styles.dateText}>{dayjs(date).format('DD-MMM-YYYY')}</Text>
                      <Ionicons name="calendar-outline" size={18} color={Theme.colors.textSecondary} />
                    </TouchableOpacity>
                    {showDatePicker && (
                      <DateTimePicker
                        value={date}
                        mode="date"
                        display="default"
                        onChange={(event, selectedDate) => {
                          setShowDatePicker(false);
                          if (selectedDate) setDate(selectedDate);
                        }}
                      />
                    )}
                  </View>

                  {/* Billing Month Picker */}
                  <View style={[styles.inputGroup, { flex: 1, marginLeft: Theme.spacing.xs }]}>
                    <Text style={styles.label}>Bill Month *</Text>
                    <TouchableOpacity 
                      style={styles.datePickerBtn} 
                      onPress={() => {
                        setSelectedYear(billingDate.getFullYear());
                        setMonthModalVisible(true);
                      }}
                    >
                      <Text style={styles.dateText}>{dayjs(billingDate).format('MMMM-YYYY')}</Text>
                      <Ionicons name="calendar-outline" size={18} color={Theme.colors.textSecondary} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Cash/Bank Account Selector */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Debit Cash/Bank Account *</Text>
                  <TouchableOpacity 
                    style={styles.pickerContainer}
                    onPress={() => openSelectModal('cashBank')}
                  >
                    <Text style={[styles.selectorText, !cashBankAccount && { color: Theme.colors.textSecondary }]}>
                      {cashBankAccount ? cashBankAccounts.find(a => a.account === cashBankAccount)?.title || cashBankAccount : 'Select Account'}
                    </Text>
                    <Ionicons name="chevron-down" size={20} color={Theme.colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {/* Narration Selector */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Narration Template</Text>
                  <TouchableOpacity 
                    style={styles.pickerContainer}
                    onPress={() => openSelectModal('narration')}
                  >
                    <Text style={[styles.selectorText, !narration && { color: Theme.colors.textSecondary }]}>
                      {narration ? narrations.find(n => n.code === narration)?.title || narration : 'Select Narration'}
                    </Text>
                    <Ionicons name="chevron-down" size={20} color={Theme.colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {/* Custom Remarks */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Voucher Remarks / Narration</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Defaults to: Monthly Bill Collection for [Month]"
                    placeholderTextColor={Theme.colors.textSecondary}
                    value={remarks}
                    onChangeText={setRemarks}
                  />
                </View>
              </View>

              {/* Customers List Header */}
              <View style={[styles.section, { paddingBottom: Theme.spacing.sm, marginBottom: Theme.spacing.sm }]}>
                <View style={styles.listHeaderRow}>
                  <View>
                    <Text style={styles.sectionTitle}>Customer Balances</Text>
                    {selectedProfileId !== 'ALL' && (
                      <Text style={styles.filterSubText}>
                        Showing {filteredCustomers.length} of {customers.length} customers
                      </Text>
                    )}
                  </View>
                  {fetchingBalances ? (
                    <ActivityIndicator size="small" color={Theme.colors.primary} />
                  ) : (
                    <TouchableOpacity style={styles.selectAllBtn} onPress={handleSelectAll}>
                      <Ionicons 
                        name={isAllVisibleSelected ? "checkbox" : "square-outline"} 
                        size={20} 
                        color={isAllVisibleSelected ? Theme.colors.primary : Theme.colors.textSecondary} 
                      />
                      <Text style={[styles.selectAllText, isAllVisibleSelected && { color: Theme.colors.primary }]}>Select All</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Profile Filter Dropdown */}
                <View style={[styles.inputGroup, { marginBottom: 4 }]}>
                  <Text style={styles.label}>Filter by Profile</Text>
                  <TouchableOpacity 
                    style={styles.pickerContainer}
                    onPress={() => openSelectModal('profile')}
                  >
                    <Text style={styles.selectorText}>
                      {selectedProfileId === 'ALL' ? 'ALL' : supplyOrders.find(o => o.id === selectedProfileId)?.title || 'ALL'}
                    </Text>
                    <Ionicons name="chevron-down" size={20} color={Theme.colors.textSecondary} />
                  </TouchableOpacity>
                </View>
              </View>
            </>
          }
          ListEmptyComponent={
            fetchingBalances ? (
              <View style={styles.innerLoading}>
                <ActivityIndicator size="large" color={Theme.colors.primary} />
                <Text style={styles.loadingText}>Fetching customer balances...</Text>
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <Ionicons name="checkmark-circle-outline" size={48} color={Theme.colors.success} />
                <Text style={styles.emptyText}>
                  {selectedProfileId === 'ALL'
                    ? 'All customer bills are clear for this month!'
                    : 'No outstanding balances for customers in this profile.'}
                </Text>
              </View>
            )
          }
        />

        {/* Premium Total & Save Footer */}
        <View style={styles.footer}>
          <View style={styles.footerDetails}>
            <Text style={styles.footerLabel}>Selected Customers</Text>
            <Text style={styles.footerValue}>{selectedCustomersCount} selected</Text>
          </View>
          <View style={styles.footerDetails}>
            <Text style={styles.footerLabel}>Total Collection</Text>
            <Text style={[styles.footerValue, { color: Theme.colors.success }]}>
              Rs. {totalReceiptAmount.toLocaleString(undefined, { minimumFractionDigits: 0 })}
            </Text>
          </View>
          
          <TouchableOpacity 
            style={[styles.saveBtn, (!cashBankAccount || selectedCustomersCount === 0) && styles.saveBtnDisabled]} 
            onPress={handleSaveBulkReceipt} 
            disabled={saving || !cashBankAccount || selectedCustomersCount === 0}
          >
            {saving ? <ActivityIndicator color={Theme.colors.white} /> : (
              <>
                <Ionicons name="save-outline" size={20} color={Theme.colors.white} style={{ marginRight: 6 }} />
                <Text style={styles.saveBtnText}>Save Bulk</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Searchable Modals */}
        <Modal visible={selectModalVisible} animationType="slide" transparent={true}>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { maxHeight: '50%' }]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {selectModalType === 'cashBank' ? 'Select Cash/Bank' : 
                   selectModalType === 'narration' ? 'Select Narration' : 'Select Profile'}
                </Text>
                <TouchableOpacity onPress={() => setSelectModalVisible(false)}>
                  <Ionicons name="close" size={24} color={Theme.colors.text} />
                </TouchableOpacity>
              </View>
              
              <View style={styles.searchContainer}>
                <Ionicons name="search" size={20} color={Theme.colors.textSecondary} style={styles.searchIcon} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search..."
                  placeholderTextColor={Theme.colors.textSecondary}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  autoCapitalize="none"
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={20} color={Theme.colors.textSecondary} />
                  </TouchableOpacity>
                )}
              </View>

              <ScrollView keyboardShouldPersistTaps="handled">
                {selectModalType === 'cashBank' && cashBankAccounts
                  .filter(a => !debouncedModalSearch || a.title.toLowerCase().includes(debouncedModalSearch) || a.account.toLowerCase().includes(debouncedModalSearch))
                  .map(a => (
                  <TouchableOpacity key={a.account} style={styles.modalListItem} onPress={() => handleSelect(a.account)}>
                    <Text style={styles.modalListItemText}>{a.title}</Text>
                    <Text style={styles.modalListItemSub}>{a.account}</Text>
                  </TouchableOpacity>
                ))}
                {selectModalType === 'narration' && narrations
                  .filter(n => !debouncedModalSearch || n.title.toLowerCase().includes(debouncedModalSearch))
                  .map(n => (
                  <TouchableOpacity key={n.code} style={styles.modalListItem} onPress={() => handleSelect(n.code)}>
                    <Text style={styles.modalListItemText}>{n.title}</Text>
                  </TouchableOpacity>
                ))}
                {selectModalType === 'profile' && (
                  <>
                    <TouchableOpacity style={styles.modalListItem} onPress={() => handleSelect('ALL')}>
                      <Text style={styles.modalListItemText}>ALL</Text>
                      <Text style={styles.modalListItemSub}>Show all customers</Text>
                    </TouchableOpacity>
                    {supplyOrders
                      .filter(o => !debouncedModalSearch || o.title.toLowerCase().includes(debouncedModalSearch))
                      .map(o => (
                      <TouchableOpacity key={o.id} style={styles.modalListItem} onPress={() => handleSelect(o.id)}>
                        <Text style={styles.modalListItemText}>{o.title}</Text>
                      </TouchableOpacity>
                    ))}
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>

      </KeyboardAwareContainer>

      {/* Premium Custom Month & Year Picker Modal */}
      <Modal visible={monthModalVisible} animationType="fade" transparent={true}>
        <View style={styles.monthModalOverlay}>
          <View style={styles.monthModalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Billing Month</Text>
              <TouchableOpacity onPress={() => setMonthModalVisible(false)}>
                <Ionicons name="close" size={24} color={Theme.colors.text} />
              </TouchableOpacity>
            </View>

            {/* Year Selection Row */}
            <View style={styles.yearSelectorRow}>
              <TouchableOpacity onPress={() => setSelectedYear(y => y - 1)} style={styles.yearArrow}>
                <Ionicons name="chevron-back" size={24} color={Theme.colors.primary} />
              </TouchableOpacity>
              <Text style={styles.yearText}>{selectedYear}</Text>
              <TouchableOpacity onPress={() => setSelectedYear(y => y + 1)} style={styles.yearArrow}>
                <Ionicons name="chevron-forward" size={24} color={Theme.colors.primary} />
              </TouchableOpacity>
            </View>

            {/* Month Grid */}
            <View style={styles.monthGrid}>
              {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, index) => {
                const isSelected = billingDate.getMonth() === index && billingDate.getFullYear() === selectedYear;
                return (
                  <TouchableOpacity
                    key={m}
                    style={[styles.monthBox, isSelected && styles.monthBoxSelected]}
                    onPress={() => {
                      const newDate = new Date(selectedYear, index, 1);
                      handleBillingDateChange(newDate);
                      setMonthModalVisible(false);
                    }}
                  >
                    <Text style={[styles.monthBoxText, isSelected && styles.monthBoxTextSelected]}>
                      {m}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity 
              style={styles.closeMonthBtn} 
              onPress={() => setMonthModalVisible(false)}
            >
              <Text style={styles.closeMonthBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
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
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: Theme.spacing.md,
    paddingBottom: Theme.spacing.xxl,
  },
  section: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    ...Theme.shadows.sm,
  },
  sectionTitle: {
    ...Theme.typography.h3,
    color: Theme.colors.text,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  inputGroup: {
    marginBottom: Theme.spacing.md,
  },
  label: {
    ...Theme.typography.caption,
    color: Theme.colors.textSecondary,
    marginBottom: 6,
    fontWeight: '500',
  },
  textInput: {
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.sm,
    padding: Theme.spacing.sm,
    ...Theme.typography.body,
    backgroundColor: Theme.colors.background,
    color: Theme.colors.text,
  },
  pickerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.sm,
    backgroundColor: Theme.colors.background,
    padding: Theme.spacing.sm,
    height: 50,
  },
  selectorText: {
    ...Theme.typography.body,
    color: Theme.colors.text,
  },
  datePickerBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.sm,
    padding: Theme.spacing.sm,
    backgroundColor: Theme.colors.background,
    height: 50,
  },
  dateText: {
    ...Theme.typography.body,
    color: Theme.colors.text,
  },
  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  filterSubText: {
    ...Theme.typography.caption,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  selectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  selectAllText: {
    ...Theme.typography.bodyMedium,
    color: Theme.colors.textSecondary,
    marginLeft: 6,
    fontWeight: '600',
  },
  innerLoading: {
    paddingVertical: Theme.spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    ...Theme.typography.caption,
    color: Theme.colors.textSecondary,
    marginTop: Theme.spacing.sm,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Theme.spacing.xxl,
  },
  emptyText: {
    ...Theme.typography.body,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: Theme.spacing.sm,
    paddingHorizontal: Theme.spacing.xl,
  },
  customerList: {
    paddingBottom: Theme.spacing.md,
  },
  customerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.md,
    padding: Theme.spacing.sm,
    marginBottom: Theme.spacing.sm,
    backgroundColor: Theme.colors.background,
  },
  customerCardSelected: {
    borderColor: Theme.colors.primary + '60',
    backgroundColor: Theme.colors.primary + '05',
  },
  checkboxContainer: {
    padding: 4,
    marginRight: 6,
  },
  customerInfo: {
    flex: 1,
    marginRight: 6,
  },
  customerName: {
    ...Theme.typography.bodyMedium,
    color: Theme.colors.text,
    fontWeight: '600',
  },
  customerCode: {
    ...Theme.typography.caption,
    color: Theme.colors.textSecondary,
    marginTop: 1,
  },
  customerBalance: {
    ...Theme.typography.caption,
    color: Theme.colors.danger,
    fontWeight: '600',
    marginTop: 2,
  },
  amountInputContainer: {
    width: 100,
    alignItems: 'flex-end',
  },
  amountInputLabel: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
    marginBottom: 4,
  },
  amountInput: {
    width: '100%',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 4,
    fontSize: 13,
    color: Theme.colors.text,
    backgroundColor: Theme.colors.white,
    textAlign: 'right',
  },
  amountInputDisabled: {
    backgroundColor: Theme.colors.border + '30',
    color: Theme.colors.textSecondary,
  },
  footer: {
    flexDirection: 'row',
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.sm,
    backgroundColor: Theme.colors.white,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.border,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerDetails: {
    alignItems: 'flex-start',
  },
  footerLabel: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
  },
  footerValue: {
    ...Theme.typography.bodyMedium,
    fontWeight: '700',
    marginTop: 2,
  },
  saveBtn: {
    backgroundColor: Theme.colors.success,
    paddingHorizontal: Theme.spacing.lg,
    height: 48,
    borderRadius: Theme.radii.sm,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    minWidth: 120,
    ...Theme.shadows.sm,
  },
  saveBtnDisabled: {
    backgroundColor: Theme.colors.border,
    opacity: 0.6,
  },
  saveBtnText: {
    color: Theme.colors.white,
    fontWeight: '700',
    fontSize: 15,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Theme.colors.white,
    borderTopLeftRadius: Theme.radii.lg,
    borderTopRightRadius: Theme.radii.lg,
    padding: Theme.spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
    paddingBottom: Theme.spacing.sm,
  },
  modalTitle: {
    ...Theme.typography.h3,
    color: Theme.colors.text,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.background,
    borderRadius: Theme.radii.sm,
    paddingHorizontal: Theme.spacing.sm,
    marginBottom: Theme.spacing.md,
    height: 44,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    ...Theme.typography.body,
    color: Theme.colors.text,
  },
  modalListItem: {
    paddingVertical: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.background,
  },
  modalListItemText: {
    ...Theme.typography.body,
    color: Theme.colors.text,
    fontWeight: '600',
  },
  modalListItemSub: {
    ...Theme.typography.caption,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  monthModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Theme.spacing.lg,
  },
  monthModalContent: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.radii.lg,
    width: '100%',
    maxWidth: 320,
    padding: Theme.spacing.md,
    ...Theme.shadows.md,
  },
  yearSelectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: Theme.spacing.md,
    backgroundColor: Theme.colors.background,
    borderRadius: Theme.radii.sm,
    padding: Theme.spacing.xs,
  },
  yearArrow: {
    padding: Theme.spacing.sm,
  },
  yearText: {
    ...Theme.typography.h3,
    color: Theme.colors.text,
    fontWeight: '700',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: Theme.spacing.md,
  },
  monthBox: {
    width: '30%',
    aspectRatio: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: Theme.radii.sm,
    backgroundColor: Theme.colors.background,
    marginBottom: '4%',
  },
  monthBoxSelected: {
    backgroundColor: Theme.colors.primary,
  },
  monthBoxText: {
    ...Theme.typography.body,
    color: Theme.colors.text,
    fontWeight: '600',
  },
  monthBoxTextSelected: {
    color: Theme.colors.white,
  },
  closeMonthBtn: {
    backgroundColor: Theme.colors.border + '50',
    padding: Theme.spacing.sm,
    borderRadius: Theme.radii.sm,
    alignItems: 'center',
    marginTop: Theme.spacing.xs,
  },
  closeMonthBtnText: {
    ...Theme.typography.bodyMedium,
    color: Theme.colors.text,
    fontWeight: '600',
  },
});
