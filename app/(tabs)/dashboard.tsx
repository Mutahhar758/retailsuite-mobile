import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  RefreshControl,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import dayjs from 'dayjs';
import { Theme } from '../../constants/theme';
import { useAuthStore } from '../../store/authStore';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  dashboardService,
  DashboardStatsDto,
  SalesTrendDto,
  CashFlowTrendDto,
  ExpenseCategoryDto,
  RecentExpenseDto,
  StockStatusDto,
  RecentPaymentDto,
  TrendGranularity,
} from '../../services/dashboardService';
import { LineChart } from 'react-native-gifted-charts';

const screenWidth = Dimensions.get('window').width;

type PresetKey = 'today' | '7d' | 'this_month' | '30d' | 'this_year' | 'custom';

const QUICK_PRESETS: { key: Exclude<PresetKey, 'custom'>; label: string; getRange: () => [Date, Date] }[] = [
  { key: 'today', label: 'Today', getRange: () => [dayjs().toDate(), dayjs().toDate()] },
  { key: '7d', label: '7D', getRange: () => [dayjs().subtract(6, 'day').toDate(), dayjs().toDate()] },
  { key: 'this_month', label: 'This Month', getRange: () => [dayjs().startOf('month').toDate(), dayjs().toDate()] },
  { key: '30d', label: '30D', getRange: () => [dayjs().subtract(29, 'day').toDate(), dayjs().toDate()] },
  { key: 'this_year', label: 'This Year', getRange: () => [dayjs().startOf('year').toDate(), dayjs().toDate()] },
];

const formatCompact = (val: number) => {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(0)}k`;
  return `${Math.round(val)}`;
};

export default function DashboardScreen() {
  const user = useAuthStore((state) => state.user);
  const router = useRouter();

  const [fromDate, setFromDate] = useState<Date>(() => dayjs().startOf('month').toDate());
  const [toDate, setToDate] = useState<Date>(() => dayjs().toDate());
  const [activePreset, setActivePreset] = useState<PresetKey>('this_month');
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);

  const [salesGranularity, setSalesGranularity] = useState<TrendGranularity>('daily');
  const [cashFlowGranularity, setCashFlowGranularity] = useState<TrendGranularity>('monthly');

  const [stats, setStats] = useState<DashboardStatsDto | null>(null);
  const [salesTrend, setSalesTrend] = useState<SalesTrendDto[]>([]);
  const [cashFlowTrend, setCashFlowTrend] = useState<CashFlowTrendDto[]>([]);
  const [expensesByCategory, setExpensesByCategory] = useState<ExpenseCategoryDto[]>([]);
  const [recentExpenses, setRecentExpenses] = useState<RecentExpenseDto[]>([]);
  const [stockStatus, setStockStatus] = useState<StockStatusDto[]>([]);
  const [recentPayments, setRecentPayments] = useState<RecentPaymentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [salesLoading, setSalesLoading] = useState(false);
  const [cashFlowLoading, setCashFlowLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const fromDateStr = dayjs(fromDate).format('YYYY-MM-DD');
  const toDateStr = dayjs(toDate).format('YYYY-MM-DD');

  const fetchAllData = useCallback(async () => {
    const range = { fromDate: fromDateStr, toDate: toDateStr };
    try {
      const [
        statsData,
        trendData,
        cashFlowData,
        expCatData,
        recExpData,
        stockData,
        paymentsData,
      ] = await Promise.all([
        dashboardService.getStats(range).catch(() => null),
        dashboardService.getSalesTrend(range, salesGranularity).catch(() => []),
        dashboardService.getCashFlowTrend(range, cashFlowGranularity).catch(() => []),
        dashboardService.getExpensesByCategory(range).catch(() => []),
        dashboardService.getRecentExpenses(range).catch(() => []),
        dashboardService.getStockStatus(toDateStr).catch(() => []),
        dashboardService.getRecentPayments(range).catch(() => []),
      ]);
      if (statsData) setStats(statsData);
      setSalesTrend(trendData || []);
      setCashFlowTrend(cashFlowData || []);
      setExpensesByCategory(expCatData || []);
      setRecentExpenses(recExpData || []);
      setStockStatus(stockData || []);
      setRecentPayments(paymentsData || []);
    } catch (error) {
      console.log('Failed to fetch dashboard data', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fromDateStr, toDateStr, salesGranularity, cashFlowGranularity]);

  useEffect(() => {
    fetchAllData();
  }, [fromDateStr, toDateStr]);

  // Refetch only sales trend when sales granularity toggles
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    setSalesLoading(true);
    dashboardService
      .getSalesTrend({ fromDate: fromDateStr, toDate: toDateStr }, salesGranularity)
      .then((data) => {
        if (!cancelled) setSalesTrend(data || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSalesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [salesGranularity]);

  // Refetch only cash & bank flow trend when cash flow granularity toggles
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    setCashFlowLoading(true);
    dashboardService
      .getCashFlowTrend({ fromDate: fromDateStr, toDate: toDateStr }, cashFlowGranularity)
      .then((data) => {
        if (!cancelled) setCashFlowTrend(data || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setCashFlowLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cashFlowGranularity]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchAllData();
  };

  const handlePresetPress = (preset: (typeof QUICK_PRESETS)[number]) => {
    const [nextFrom, nextTo] = preset.getRange();
    setActivePreset(preset.key);
    setFromDate(nextFrom);
    setToDate(nextTo);
    setPickerTarget(null);
    setFilterModalVisible(false);
  };

  const handleDateChange = (_event: any, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setPickerTarget(null);
    }
    if (!selectedDate) return;

    setActivePreset('custom');
    if (pickerTarget === 'from') {
      setFromDate(selectedDate);
      if (dayjs(selectedDate).isAfter(dayjs(toDate), 'day')) {
        setToDate(selectedDate);
      }
    } else if (pickerTarget === 'to') {
      setToDate(selectedDate);
      if (dayjs(selectedDate).isBefore(dayjs(fromDate), 'day')) {
        setFromDate(selectedDate);
      }
    }
  };

  const SummaryCard = ({ title, value, icon, color, delay }: any) => (
    <Animated.View entering={FadeInDown.delay(delay).duration(500)} style={[styles.card, { borderLeftColor: color, borderLeftWidth: 4 }]}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconContainer, { backgroundColor: color + '20' }]}>
          <Ionicons name={icon} size={22} color={color} />
        </View>
      </View>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardValue} adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
    </Animated.View>
  );

  const GranularityToggle = ({
    value,
    onChange,
  }: {
    value: TrendGranularity;
    onChange: (next: TrendGranularity) => void;
  }) => (
    <View style={styles.toggleGroup}>
      {(['daily', 'monthly'] as TrendGranularity[]).map((opt) => {
        const active = value === opt;
        return (
          <TouchableOpacity
            key={opt}
            onPress={() => onChange(opt)}
            style={[styles.toggleBtn, active && styles.toggleBtnActive]}
          >
            <Text style={[styles.toggleBtnText, active && styles.toggleBtnTextActive]}>
              {opt === 'daily' ? 'Daily' : 'Monthly'}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Theme.colors.background }}>
        <ActivityIndicator size="large" color={Theme.colors.primary} />
      </View>
    );
  }

  const lowStockItems = stockStatus.filter(
    s => s.status === 'Low Stock' || s.status === 'Out of Stock' || s.lowStockAlert
  );

  const totalExpenseCatSum = expensesByCategory.reduce((acc, e) => acc + (e.value || 0), 0);

  const salesChartData =
    salesTrend.length > 0
      ? salesTrend.map((s) => ({
          value: s.sales,
          label: salesGranularity === 'daily' ? s.month : s.month.substring(0, 6),
        }))
      : [{ value: 0, label: '-' }];

  const compactDateLabel =
    fromDateStr === toDateStr
      ? dayjs(fromDate).format('DD MMM')
      : `${dayjs(fromDate).format('DD MMM')} - ${dayjs(toDate).format('DD MMM')}`;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Header Section with Compact Inline Date Filter Pill */}
        <Animated.View entering={FadeInDown.duration(500)} style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>Hello, {user?.email?.split('@')[0] || 'Admin'} 👋</Text>
            <TouchableOpacity
              style={styles.compactFilterPill}
              onPress={() => setFilterModalVisible(true)}
              activeOpacity={0.75}
            >
              <Ionicons name="calendar-outline" size={13} color={Theme.colors.primary} />
              <Text style={styles.compactFilterText}>{compactDateLabel}</Text>
              <Ionicons name="chevron-down" size={13} color={Theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={() => router.push('/profile')} style={styles.profileBtn}>
            <Ionicons name="person-outline" size={24} color={Theme.colors.primary} />
          </TouchableOpacity>
        </Animated.View>

        {/* Compact Date Range Bottom-Sheet Modal */}
        <Modal
          visible={filterModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => {
            setPickerTarget(null);
            setFilterModalVisible(false);
          }}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => {
              setPickerTarget(null);
              setFilterModalVisible(false);
            }}
          >
            <TouchableOpacity activeOpacity={1} style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Select Date Range</Text>
                <TouchableOpacity
                  onPress={() => {
                    setPickerTarget(null);
                    setFilterModalVisible(false);
                  }}
                >
                  <Ionicons name="close" size={20} color={Theme.colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <View style={styles.presetWrap}>
                {QUICK_PRESETS.map((preset) => {
                  const isActive = activePreset === preset.key;
                  return (
                    <TouchableOpacity
                      key={preset.key}
                      onPress={() => handlePresetPress(preset)}
                      style={[styles.presetChip, isActive && styles.presetChipActive]}
                    >
                      <Text style={[styles.presetChipText, isActive && styles.presetChipTextActive]}>
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.dateRangeRow}>
                <TouchableOpacity
                  style={styles.dateChip}
                  onPress={() => setPickerTarget(pickerTarget === 'from' ? null : 'from')}
                >
                  <Ionicons name="calendar-outline" size={15} color={Theme.colors.primary} />
                  <View>
                    <Text style={styles.dateChipLabel}>From</Text>
                    <Text style={styles.dateChipValue}>{dayjs(fromDate).format('DD MMM YYYY')}</Text>
                  </View>
                </TouchableOpacity>

                <Ionicons name="arrow-forward" size={14} color={Theme.colors.textSecondary} />

                <TouchableOpacity
                  style={styles.dateChip}
                  onPress={() => setPickerTarget(pickerTarget === 'to' ? null : 'to')}
                >
                  <Ionicons name="calendar-outline" size={15} color={Theme.colors.primary} />
                  <View>
                    <Text style={styles.dateChipLabel}>To</Text>
                    <Text style={styles.dateChipValue}>{dayjs(toDate).format('DD MMM YYYY')}</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {pickerTarget && (
                <View style={styles.pickerWrapper}>
                  <DateTimePicker
                    value={pickerTarget === 'from' ? fromDate : toDate}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={handleDateChange}
                  />
                  {Platform.OS === 'ios' && (
                    <TouchableOpacity style={styles.pickerDoneBtn} onPress={() => setPickerTarget(null)}>
                      <Text style={styles.pickerDoneText}>Done</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              <TouchableOpacity
                style={styles.applyBtn}
                onPress={() => {
                  setPickerTarget(null);
                  setFilterModalVisible(false);
                }}
              >
                <Text style={styles.applyBtnText}>Apply</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        {/* Top 4 Widgets Grid */}
        <View style={styles.grid}>
          <SummaryCard
            title="Total Sales"
            value={stats ? `Rs. ${stats.totalSalesMTD.toLocaleString(undefined, { minimumFractionDigits: 0 })}` : 'Rs. 0'}
            icon="cart-outline" color={Theme.colors.primary} delay={150}
          />
          <SummaryCard
            title="Cash & Bank In"
            value={stats ? `Rs. ${stats.cashInMTD.toLocaleString(undefined, { minimumFractionDigits: 0 })}` : 'Rs. 0'}
            icon="arrow-down-outline" color={Theme.colors.success} delay={250}
          />
          <SummaryCard
            title="Cash & Bank Out"
            value={stats ? `Rs. ${stats.cashOutMTD.toLocaleString(undefined, { minimumFractionDigits: 0 })}` : 'Rs. 0'}
            icon="arrow-up-outline" color={Theme.colors.danger} delay={350}
          />
          <SummaryCard
            title="Total Stock Value"
            value={stats ? `Rs. ${stats.totalStockValue.toLocaleString(undefined, { minimumFractionDigits: 0 })}` : 'Rs. 0'}
            icon="cube-outline" color={Theme.colors.warning} delay={450}
          />
        </View>

        {/* Low Stock Alert Banner / Section */}
        {lowStockItems.length > 0 && (
          <Animated.View entering={FadeInDown.delay(500).duration(500)} style={styles.lowStockSection}>
            <View style={styles.sectionHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="warning-outline" size={20} color="#d97706" />
                <Text style={styles.sectionTitleInline}>Low Stock Alerts ({lowStockItems.length})</Text>
              </View>
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/(tabs)/reports', params: { reportType: 'stock_balance' } })}
              >
                <Text style={styles.linkText}>View All</Text>
              </TouchableOpacity>
            </View>
            {lowStockItems.slice(0, 5).map((item, idx) => {
              const isOut = item.qty <= 0 || item.status === 'Out of Stock';
              return (
                <View key={`${item.code || item.name}_${idx}`} style={styles.stockRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stockName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.stockMeta}>
                      Threshold: {item.lowStockQty ?? 0} • Value: Rs. {(item.value || 0).toLocaleString()}
                    </Text>
                  </View>
                  <View style={[styles.stockBadge, { backgroundColor: isOut ? '#fef2f2' : '#fffbeb' }]}>
                    <Text style={[styles.stockBadgeText, { color: isOut ? '#dc2626' : '#d97706' }]}>
                      {item.qty} Left
                    </Text>
                  </View>
                </View>
              );
            })}
          </Animated.View>
        )}

        {/* Sales Trend Graph */}
        <Animated.View entering={FadeInDown.delay(550).duration(500)} style={styles.chartSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitleInline}>Sales Trend</Text>
            <GranularityToggle value={salesGranularity} onChange={setSalesGranularity} />
          </View>
          {salesLoading ? (
            <View style={{ height: 200, justifyContent: 'center', alignItems: 'center' }}>
              <ActivityIndicator size="small" color={Theme.colors.primary} />
            </View>
          ) : (
            <LineChart
              data={salesChartData}
              width={screenWidth - Theme.spacing.md * 2 - 80}
              height={200}
              spacing={salesGranularity === 'daily' ? 46 : 44}
              thickness={3}
              color={Theme.colors.primary}
              dataPointsColor={Theme.colors.primary}
              dataPointsRadius={4}
              startFillColor={Theme.colors.primary}
              endFillColor={Theme.colors.white}
              startOpacity={0.2}
              endOpacity={0.0}
              areaChart
              yAxisLabelWidth={45}
              yAxisTextStyle={{ color: Theme.colors.textSecondary, fontSize: 10 }}
              xAxisLabelTextStyle={{ color: Theme.colors.textSecondary, fontSize: 9 }}
              formatYLabel={(label) => {
                const val = parseInt(label, 10);
                if (isNaN(val)) return label;
                if (val >= 1000000) return (val / 1000000).toFixed(1) + 'M';
                if (val >= 1000) return (val / 1000).toFixed(0) + 'K';
                return label;
              }}
              rulesColor={Theme.colors.border}
              yAxisColor={Theme.colors.border}
              xAxisColor={Theme.colors.border}
              isAnimated
            />
          )}
        </Animated.View>

        {/* Cash & Bank Flow Trend Section */}
        {cashFlowTrend.length > 0 && (
          <Animated.View entering={FadeInDown.delay(600).duration(500)} style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitleInline}>Cash &amp; Bank Flow</Text>
              <GranularityToggle value={cashFlowGranularity} onChange={setCashFlowGranularity} />
            </View>
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: Theme.colors.success }} />
                <Text style={{ fontSize: 11, color: Theme.colors.textSecondary }}>Cash &amp; Bank In</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: Theme.colors.danger }} />
                <Text style={{ fontSize: 11, color: Theme.colors.textSecondary }}>Cash &amp; Bank Out</Text>
              </View>
            </View>
            {cashFlowLoading ? (
              <View style={{ height: 120, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="small" color={Theme.colors.primary} />
              </View>
            ) : (
              cashFlowTrend.slice(-7).map((cf, idx) => {
                const maxVal = Math.max(cf.cashIn || 0, cf.cashOut || 0, 1);
                const inPct = Math.min(100, Math.round(((cf.cashIn || 0) / maxVal) * 100));
                const outPct = Math.min(100, Math.round(((cf.cashOut || 0) / maxVal) * 100));
                return (
                  <View key={`${cf.month}_${idx}`} style={styles.cfRow}>
                    <Text style={styles.cfMonth} numberOfLines={1}>{cf.month}</Text>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.cfBarTrack}>
                        <View style={[styles.cfBarFill, { width: `${inPct}%`, backgroundColor: Theme.colors.success }]} />
                      </View>
                      <View style={styles.cfBarTrack}>
                        <View style={[styles.cfBarFill, { width: `${outPct}%`, backgroundColor: Theme.colors.danger }]} />
                      </View>
                    </View>
                    <View style={styles.cfValues}>
                      <Text style={[styles.cfValText, { color: Theme.colors.success }]}>
                        +{formatCompact(cf.cashIn || 0)}
                      </Text>
                      <Text style={[styles.cfValText, { color: Theme.colors.danger }]}>
                        -{formatCompact(cf.cashOut || 0)}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </Animated.View>
        )}

        {/* Expenses by Category & Recent Expenses */}
        {(expensesByCategory.length > 0 || recentExpenses.length > 0) && (
          <Animated.View entering={FadeInDown.delay(650).duration(500)} style={styles.section}>
            <Text style={styles.sectionTitle}>Expenses Breakdown</Text>
            {expensesByCategory.slice(0, 5).map((exp, idx) => {
              const pct = totalExpenseCatSum > 0 ? Math.round((exp.value / totalExpenseCatSum) * 100) : 0;
              return (
                <View key={`${exp.category}_${idx}`} style={styles.expCatRow}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={styles.expCatName}>{exp.category}</Text>
                    <Text style={styles.expCatAmount}>Rs. {exp.value.toLocaleString()} ({pct}%)</Text>
                  </View>
                  <View style={styles.cfBarTrack}>
                    <View style={[styles.cfBarFill, { width: `${pct}%`, backgroundColor: '#8b5cf6' }]} />
                  </View>
                </View>
              );
            })}

            {recentExpenses.length > 0 && (
              <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: Theme.colors.border }}>
                <Text style={[styles.cardTitle, { fontWeight: '700', marginBottom: 8 }]}>Recent Expense Vouchers</Text>
                {recentExpenses.slice(0, 4).map((re, idx) => (
                  <View key={`${re.id}_${idx}`} style={styles.recentExpenseRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.activityTitle} numberOfLines={1}>{re.category}</Text>
                      <Text style={styles.activityTime}>{new Date(re.date).toLocaleDateString()} • #{re.id}</Text>
                    </View>
                    <Text style={[styles.activityAmount, { color: Theme.colors.danger }]}>
                      Rs. {re.amount.toLocaleString()}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </Animated.View>
        )}

        {/* Recent Cash & Bank Transactions Section */}
        <Animated.View entering={FadeInDown.delay(700).duration(500)} style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Cash &amp; Bank Transactions</Text>
          </View>

          {recentPayments.length === 0 ? (
            <Text style={styles.emptyText}>No transactions found for this period.</Text>
          ) : (
            recentPayments.map((payment, index) => (
              <View key={`${payment.id}_${index}`} style={styles.activityItem}>
                <View style={[styles.iconContainer, { backgroundColor: payment.type === 'In' ? Theme.colors.success + '20' : Theme.colors.danger + '20' }]}>
                  <Ionicons name={payment.type === 'In' ? 'arrow-down-outline' : 'arrow-up-outline'} size={20} color={payment.type === 'In' ? Theme.colors.success : Theme.colors.danger} />
                </View>
                <View style={styles.activityContent}>
                  <Text style={styles.activityTitle} numberOfLines={1}>{payment.party || 'Unknown'}</Text>
                  <Text style={styles.activityTime}>{new Date(payment.date).toLocaleDateString()} • #{payment.id}</Text>
                </View>
                <View style={styles.amountContainer}>
                  <Text style={[styles.activityAmount, { color: payment.type === 'In' ? Theme.colors.success : Theme.colors.danger }]}>
                    {payment.type === 'In' ? '+' : '-'}Rs. {payment.amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </Text>
                  <View style={[styles.statusBadge, { backgroundColor: payment.status === 'Completed' ? Theme.colors.success + '20' : Theme.colors.warning + '20' }]}>
                    <Text style={[styles.statusText, { color: payment.status === 'Completed' ? Theme.colors.success : Theme.colors.warning }]}>
                      {payment.status}
                    </Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </Animated.View>

      </ScrollView>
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
  content: {
    padding: Theme.spacing.md,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
    marginTop: Theme.spacing.sm,
  },
  greeting: {
    ...Theme.typography.h2,
    color: Theme.colors.text,
    marginBottom: 4,
  },
  subtitle: {
    ...Theme.typography.caption,
    color: Theme.colors.textSecondary,
  },
  profileBtn: {
    backgroundColor: Theme.colors.white,
    padding: Theme.spacing.sm,
    borderRadius: Theme.radii.round,
    ...Theme.shadows.sm,
  },
  compactFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: Theme.colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    marginTop: 2,
  },
  compactFilterText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Theme.colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    ...Theme.typography.h3,
    color: Theme.colors.text,
  },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  applyBtn: {
    marginTop: 14,
    backgroundColor: Theme.colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  applyBtnText: {
    color: Theme.colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Theme.colors.background,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  presetChipActive: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  presetChipTextActive: {
    color: Theme.colors.white,
  },
  dateRangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.colors.background,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  dateChipLabel: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
  },
  dateChipValue: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  pickerWrapper: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.border,
    paddingTop: 8,
  },
  pickerDoneBtn: {
    alignSelf: 'flex-end',
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: Theme.colors.primary,
    borderRadius: 8,
  },
  pickerDoneText: {
    color: Theme.colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  toggleGroup: {
    flexDirection: 'row',
    backgroundColor: Theme.colors.background,
    borderRadius: 8,
    padding: 2,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  toggleBtnActive: {
    backgroundColor: Theme.colors.primary,
  },
  toggleBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  toggleBtnTextActive: {
    color: Theme.colors.white,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: Theme.spacing.md,
    marginBottom: Theme.spacing.lg,
  },
  card: {
    width: '47%',
    backgroundColor: Theme.colors.white,
    padding: Theme.spacing.md,
    borderRadius: Theme.radii.lg,
    ...Theme.shadows.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Theme.spacing.sm,
  },
  iconContainer: {
    width: 38,
    height: 38,
    borderRadius: Theme.radii.round,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTitle: {
    ...Theme.typography.small,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.xs,
  },
  cardValue: {
    ...Theme.typography.h3,
    color: Theme.colors.text,
  },
  lowStockSection: {
    backgroundColor: '#fffbeb',
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.lg,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitleInline: {
    ...Theme.typography.h3,
    color: Theme.colors.text,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.primary,
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#fef3c7',
  },
  stockName: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  stockMeta: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
  },
  stockBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stockBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chartSection: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.radii.xl,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.sm,
  },
  section: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.radii.xl,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
  },
  sectionTitle: {
    ...Theme.typography.h3,
    color: Theme.colors.text,
    marginBottom: 10,
  },
  cfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 10,
  },
  cfMonth: {
    width: 48,
    fontSize: 11,
    fontWeight: '700',
    color: Theme.colors.textSecondary,
  },
  cfBarTrack: {
    height: 7,
    backgroundColor: Theme.colors.background,
    borderRadius: 4,
    overflow: 'hidden',
  },
  cfBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  cfValues: {
    width: 55,
    alignItems: 'flex-end',
  },
  cfValText: {
    fontSize: 10,
    fontWeight: '700',
  },
  expCatRow: {
    marginBottom: 10,
  },
  expCatName: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  expCatAmount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6d28d9',
  },
  recentExpenseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  emptyText: {
    ...Theme.typography.body,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    marginTop: Theme.spacing.md,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  activityContent: {
    flex: 1,
    marginLeft: Theme.spacing.md,
  },
  activityTitle: {
    ...Theme.typography.bodyMedium,
    color: Theme.colors.text,
  },
  activityTime: {
    ...Theme.typography.small,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  amountContainer: {
    alignItems: 'flex-end',
  },
  activityAmount: {
    ...Theme.typography.bodyMedium,
    fontWeight: '600',
  },
  statusBadge: {
    marginTop: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
});
