import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  RefreshControl,
  Platform,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import dayjs from 'dayjs';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Theme } from '../../constants/theme';
import { useAuthStore } from '../../store/authStore';
import { useAppStore } from '../../store/appStore';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  dashboardService,
  TrendGranularity,
} from '../../services/dashboardService';
import { queryKeys } from '../../services/queryClient';
import { LineChart } from 'react-native-gifted-charts';
import { formatCompactCurrency, formatCurrency } from '../../utils/numberUtils';
import { CardSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/ListPrimitives';

const screenWidth = Dimensions.get('window').width;

type PresetKey = 'today' | '7d' | 'this_month' | '30d' | 'this_year' | 'custom';

const QUICK_PRESETS: {
  key: Exclude<PresetKey, 'custom'>;
  label: string;
  getRange: () => [Date, Date];
}[] = [
  { key: 'today', label: 'Today', getRange: () => [dayjs().toDate(), dayjs().toDate()] },
  { key: '7d', label: '7D', getRange: () => [dayjs().subtract(6, 'day').toDate(), dayjs().toDate()] },
  {
    key: 'this_month',
    label: 'This Month',
    getRange: () => [dayjs().startOf('month').toDate(), dayjs().toDate()],
  },
  { key: '30d', label: '30D', getRange: () => [dayjs().subtract(29, 'day').toDate(), dayjs().toDate()] },
  {
    key: 'this_year',
    label: 'This Year',
    getRange: () => [dayjs().startOf('year').toDate(), dayjs().toDate()],
  },
];

interface SummaryCardProps {
  title: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  softBg: string;
}

const SummaryCard = React.memo<SummaryCardProps>(function SummaryCard({
  title,
  value,
  icon,
  color,
  softBg,
}) {
  return (
  <View style={[styles.card, { borderLeftColor: color, borderLeftWidth: 3.5 }]}>
    <View style={styles.cardHeader}>
      <View style={[styles.iconContainer, { backgroundColor: softBg }]}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
    </View>
    <Text style={styles.cardTitle} numberOfLines={1}>
      {title}
    </Text>
    <Text style={styles.cardValue} adjustsFontSizeToFit numberOfLines={1}>
      {value}
    </Text>
  </View>
  );
});

interface GranularityToggleProps {
  value: TrendGranularity;
  onChange: (next: TrendGranularity) => void;
}

const GranularityToggle = React.memo<GranularityToggleProps>(function GranularityToggle({
  value,
  onChange,
}) {
  return (
  <View style={styles.toggleGroup}>
    {(['daily', 'monthly'] as TrendGranularity[]).map((opt) => {
      const active = value === opt;
      return (
        <TouchableOpacity
          key={opt}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            onChange(opt);
          }}
          style={[styles.toggleBtn, active && styles.toggleBtnActive]}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
        >
          <Text style={[styles.toggleBtnText, active && styles.toggleBtnTextActive]}>
            {opt === 'daily' ? 'Daily' : 'Monthly'}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
  );
});

export default function DashboardScreen() {
  const user = useAuthStore((s) => s.user);
  const tenantId = useAppStore((s) => s.currentTenantIdentifier);
  const orgName = useAppStore(
    (s) => s.licenses.find((l) => l.tenantIdentifier === s.currentTenantIdentifier)?.name
  );
  const router = useRouter();
  const qc = useQueryClient();

  // Committed date range used by queries
  const [fromDate, setFromDate] = useState<Date>(() => dayjs().startOf('month').toDate());
  const [toDate, setToDate] = useState<Date>(() => dayjs().toDate());
  const [activePreset, setActivePreset] = useState<PresetKey>('this_month');

  // Draft date state inside modal — prevents firing 7 API calls while picking dates
  const [draftFromDate, setDraftFromDate] = useState<Date>(fromDate);
  const [draftToDate, setDraftToDate] = useState<Date>(toDate);
  const [draftPreset, setDraftPreset] = useState<PresetKey>(activePreset);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);

  const [salesGranularity, setSalesGranularity] = useState<TrendGranularity>('daily');
  const [cashFlowGranularity, setCashFlowGranularity] = useState<TrendGranularity>('monthly');
  const [refreshing, setRefreshing] = useState(false);

  const fromDateStr = useMemo(() => dayjs(fromDate).format('YYYY-MM-DD'), [fromDate]);
  const toDateStr = useMemo(() => dayjs(toDate).format('YYYY-MM-DD'), [toDate]);

  // Independent progressive queries — each card renders as soon as its data arrives
  const statsQuery = useQuery({
    queryKey: queryKeys.dashboard.stats(tenantId, fromDateStr, toDateStr),
    queryFn: () => dashboardService.getStats({ fromDate: fromDateStr, toDate: toDateStr }),
  });

  const salesTrendQuery = useQuery({
    queryKey: queryKeys.dashboard.salesTrend(tenantId, fromDateStr, toDateStr, salesGranularity),
    queryFn: () =>
      dashboardService.getSalesTrend({ fromDate: fromDateStr, toDate: toDateStr }, salesGranularity),
  });

  const cashFlowQuery = useQuery({
    queryKey: queryKeys.dashboard.cashFlowTrend(
      tenantId,
      fromDateStr,
      toDateStr,
      cashFlowGranularity
    ),
    queryFn: () =>
      dashboardService.getCashFlowTrend(
        { fromDate: fromDateStr, toDate: toDateStr },
        cashFlowGranularity
      ),
  });

  const expensesCatQuery = useQuery({
    queryKey: queryKeys.dashboard.expensesByCategory(tenantId, fromDateStr, toDateStr),
    queryFn: () =>
      dashboardService.getExpensesByCategory({ fromDate: fromDateStr, toDate: toDateStr }),
  });

  const recentExpensesQuery = useQuery({
    queryKey: queryKeys.dashboard.recentExpenses(tenantId, fromDateStr, toDateStr),
    queryFn: () => dashboardService.getRecentExpenses({ fromDate: fromDateStr, toDate: toDateStr }),
  });

  const stockStatusQuery = useQuery({
    queryKey: queryKeys.dashboard.stockStatus(tenantId, toDateStr),
    queryFn: () => dashboardService.getStockStatus(toDateStr),
  });

  const recentPaymentsQuery = useQuery({
    queryKey: queryKeys.dashboard.recentPayments(tenantId, fromDateStr, toDateStr),
    queryFn: () => dashboardService.getRecentPayments({ fromDate: fromDateStr, toDate: toDateStr }),
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await qc.invalidateQueries({ queryKey: queryKeys.dashboard.all(tenantId) });
    setRefreshing(false);
  }, [qc, tenantId]);

  const openFilterModal = useCallback(() => {
    setDraftFromDate(fromDate);
    setDraftToDate(toDate);
    setDraftPreset(activePreset);
    setPickerTarget(null);
    setFilterModalVisible(true);
  }, [fromDate, toDate, activePreset]);

  const handlePresetPress = useCallback((preset: (typeof QUICK_PRESETS)[number]) => {
    Haptics.selectionAsync().catch(() => {});
    const [nextFrom, nextTo] = preset.getRange();
    setActivePreset(preset.key);
    setFromDate(nextFrom);
    setToDate(nextTo);
    setPickerTarget(null);
    setFilterModalVisible(false);
  }, []);

  const handleDraftDateChange = useCallback(
    (_event: any, selectedDate?: Date) => {
      if (Platform.OS === 'android') {
        setPickerTarget(null);
      }
      if (!selectedDate) return;

      setDraftPreset('custom');
      if (pickerTarget === 'from') {
        setDraftFromDate(selectedDate);
        if (dayjs(selectedDate).isAfter(dayjs(draftToDate), 'day')) {
          setDraftToDate(selectedDate);
        }
      } else if (pickerTarget === 'to') {
        setDraftToDate(selectedDate);
        if (dayjs(selectedDate).isBefore(dayjs(draftFromDate), 'day')) {
          setDraftFromDate(selectedDate);
        }
      }
    },
    [pickerTarget, draftFromDate, draftToDate]
  );

  const handleApplyFilter = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFromDate(draftFromDate);
    setToDate(draftToDate);
    setActivePreset(draftPreset);
    setPickerTarget(null);
    setFilterModalVisible(false);
  }, [draftFromDate, draftToDate, draftPreset]);

  const stats = statsQuery.data ?? null;
  const salesTrend = useMemo(() => salesTrendQuery.data ?? [], [salesTrendQuery.data]);
  const cashFlowTrend = useMemo(() => cashFlowQuery.data ?? [], [cashFlowQuery.data]);
  const expensesByCategory = useMemo(() => expensesCatQuery.data ?? [], [expensesCatQuery.data]);
  const recentExpenses = useMemo(() => recentExpensesQuery.data ?? [], [recentExpensesQuery.data]);
  const stockStatus = useMemo(() => stockStatusQuery.data ?? [], [stockStatusQuery.data]);
  const recentPayments = useMemo(() => recentPaymentsQuery.data ?? [], [recentPaymentsQuery.data]);

  const lowStockItems = useMemo(
    () =>
      stockStatus.filter(
        (s) => s.status === 'Low Stock' || s.status === 'Out of Stock' || s.lowStockAlert
      ),
    [stockStatus]
  );

  const totalExpenseCatSum = useMemo(
    () => expensesByCategory.reduce((acc, e) => acc + (e.value || 0), 0),
    [expensesByCategory]
  );

  const salesChartData = useMemo(
    () =>
      salesTrend.length > 0
        ? salesTrend.map((s) => ({
            value: s.sales,
            label: salesGranularity === 'daily' ? s.month : s.month.substring(0, 6),
          }))
        : [{ value: 0, label: '-' }],
    [salesTrend, salesGranularity]
  );

  const compactDateLabel = useMemo(
    () =>
      fromDateStr === toDateStr
        ? dayjs(fromDate).format('DD MMM')
        : `${dayjs(fromDate).format('DD MMM')} – ${dayjs(toDate).format('DD MMM')}`,
    [fromDate, toDate, fromDateStr, toDateStr]
  );

  const displayName = user?.email?.split('@')[0] || 'Admin';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Theme.colors.primary}
            colors={[Theme.colors.primary]}
          />
        }
      >
        {/* Header Section */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting} numberOfLines={1}>
              Hello, {displayName}
            </Text>
            <View style={styles.subHeaderRow}>
              {orgName ? (
                <View style={styles.orgBadge}>
                  <Ionicons name="business-outline" size={12} color={Theme.colors.textSecondary} />
                  <Text style={styles.orgBadgeText} numberOfLines={1}>
                    {orgName}
                  </Text>
                </View>
              ) : null}
              <TouchableOpacity
                style={styles.compactFilterPill}
                onPress={openFilterModal}
                activeOpacity={0.75}
                hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              >
                <Ionicons name="calendar-outline" size={14} color={Theme.colors.primary} />
                <Text style={styles.compactFilterText}>{compactDateLabel}</Text>
                <Ionicons name="chevron-down" size={14} color={Theme.colors.primary} />
              </TouchableOpacity>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => router.push('/profile')}
            style={styles.profileBtn}
            accessibilityLabel="Open profile"
          >
            <Ionicons name="person-outline" size={22} color={Theme.colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Date Range Bottom-Sheet Modal */}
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
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={22} color={Theme.colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <View style={styles.presetWrap}>
                {QUICK_PRESETS.map((preset) => {
                  const isActive = draftPreset === preset.key;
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
                  <Ionicons name="calendar-outline" size={16} color={Theme.colors.primary} />
                  <View>
                    <Text style={styles.dateChipLabel}>From</Text>
                    <Text style={styles.dateChipValue}>
                      {dayjs(draftFromDate).format('DD MMM YYYY')}
                    </Text>
                  </View>
                </TouchableOpacity>

                <Ionicons name="arrow-forward" size={16} color={Theme.colors.textMuted} />

                <TouchableOpacity
                  style={styles.dateChip}
                  onPress={() => setPickerTarget(pickerTarget === 'to' ? null : 'to')}
                >
                  <Ionicons name="calendar-outline" size={16} color={Theme.colors.primary} />
                  <View>
                    <Text style={styles.dateChipLabel}>To</Text>
                    <Text style={styles.dateChipValue}>
                      {dayjs(draftToDate).format('DD MMM YYYY')}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

              {pickerTarget && (
                <View style={styles.pickerWrapper}>
                  <DateTimePicker
                    value={pickerTarget === 'from' ? draftFromDate : draftToDate}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={handleDraftDateChange}
                  />
                  {Platform.OS === 'ios' && (
                    <TouchableOpacity
                      style={styles.pickerDoneBtn}
                      onPress={() => setPickerTarget(null)}
                    >
                      <Text style={styles.pickerDoneText}>Done</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              <TouchableOpacity style={styles.applyBtn} onPress={handleApplyFilter}>
                <Text style={styles.applyBtnText}>Apply Date Range</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        {/* Top 4 KPI Widgets (Progressive Skeletons / Error State) */}
        {statsQuery.isError && !stats ? (
          <ErrorState
            message="Failed to load dashboard metrics. Pull down or tap Try Again."
            onRetry={() => onRefresh()}
          />
        ) : statsQuery.isPending ? (
          <View style={styles.grid}>
            <CardSkeleton style={styles.skeletonCard} />
            <CardSkeleton style={styles.skeletonCard} />
            <CardSkeleton style={styles.skeletonCard} />
            <CardSkeleton style={styles.skeletonCard} />
          </View>
        ) : (
          <View style={styles.grid}>
            <SummaryCard
              title="Total Sales"
              value={formatCurrency(stats?.totalSalesMTD)}
              icon="cart-outline"
              color={Theme.colors.primary}
              softBg={Theme.colors.primarySoft}
            />
            <SummaryCard
              title="Cash & Bank In"
              value={formatCurrency(stats?.cashInMTD)}
              icon="arrow-down-outline"
              color={Theme.colors.success}
              softBg={Theme.colors.successSoft}
            />
            <SummaryCard
              title="Cash & Bank Out"
              value={formatCurrency(stats?.cashOutMTD)}
              icon="arrow-up-outline"
              color={Theme.colors.danger}
              softBg={Theme.colors.dangerSoft}
            />
            <SummaryCard
              title="Total Stock Value"
              value={formatCurrency(stats?.totalStockValue)}
              icon="cube-outline"
              color={Theme.colors.warning}
              softBg={Theme.colors.warningSoft}
            />
          </View>
        )}

        {/* Low Stock Alert Section */}
        {lowStockItems.length > 0 && (
          <View style={styles.lowStockSection}>
            <View style={styles.sectionHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="warning-outline" size={19} color={Theme.colors.warning} />
                <Text style={styles.sectionTitleInline}>
                  Low Stock Alerts ({lowStockItems.length})
                </Text>
              </View>
              <TouchableOpacity
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)/reports',
                    params: { reportType: 'stock_balance' },
                  })
                }
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.linkText}>View All</Text>
              </TouchableOpacity>
            </View>
            {lowStockItems.slice(0, 5).map((item, idx) => {
              const isOut = item.qty <= 0 || item.status === 'Out of Stock';
              return (
                <View key={`${item.code || item.name}_${idx}`} style={styles.stockRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stockName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.stockMeta}>
                      Threshold: {item.lowStockQty ?? 0} · Value: {formatCurrency(item.value)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.stockBadge,
                      { backgroundColor: isOut ? Theme.colors.dangerSoft : Theme.colors.warningSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.stockBadgeText,
                        { color: isOut ? Theme.colors.danger : Theme.colors.warningDark },
                      ]}
                    >
                      {item.qty} Left
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Sales Trend Graph */}
        <View style={styles.chartSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitleInline}>Sales Trend</Text>
            <GranularityToggle value={salesGranularity} onChange={setSalesGranularity} />
          </View>
          {salesTrendQuery.isPending ? (
            <Skeleton height={190} borderRadius={Theme.radii.md} />
          ) : (
            <LineChart
              data={salesChartData}
              width={screenWidth - Theme.spacing.md * 2 - 76}
              height={196}
              spacing={salesGranularity === 'daily' ? 46 : 44}
              thickness={2.5}
              color={Theme.colors.primary}
              dataPointsColor={Theme.colors.primary}
              dataPointsRadius={3.5}
              startFillColor={Theme.colors.primary}
              endFillColor={Theme.colors.surface}
              startOpacity={0.18}
              endOpacity={0.0}
              areaChart
              yAxisLabelWidth={44}
              yAxisTextStyle={{ color: Theme.colors.textMuted, fontSize: 10 }}
              xAxisLabelTextStyle={{ color: Theme.colors.textMuted, fontSize: 9 }}
              formatYLabel={(label) => {
                const val = parseInt(label, 10);
                if (isNaN(val)) return label;
                return formatCompactCurrency(val, false);
              }}
              rulesColor={Theme.colors.borderSubtle}
              yAxisColor={Theme.colors.border}
              xAxisColor={Theme.colors.border}
            />
          )}
        </View>

        {/* Cash & Bank Flow Trend */}
        {(cashFlowQuery.isPending || cashFlowTrend.length > 0) && (
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitleInline}>Cash &amp; Bank Flow</Text>
              <GranularityToggle value={cashFlowGranularity} onChange={setCashFlowGranularity} />
            </View>
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: Theme.colors.success }]} />
                <Text style={styles.legendText}>Cash &amp; Bank In</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: Theme.colors.danger }]} />
                <Text style={styles.legendText}>Cash &amp; Bank Out</Text>
              </View>
            </View>
            {cashFlowQuery.isPending ? (
              <Skeleton height={120} borderRadius={Theme.radii.md} />
            ) : (
              cashFlowTrend.slice(-7).map((cf, idx) => {
                const maxVal = Math.max(cf.cashIn || 0, cf.cashOut || 0, 1);
                const inPct = Math.min(100, Math.round(((cf.cashIn || 0) / maxVal) * 100));
                const outPct = Math.min(100, Math.round(((cf.cashOut || 0) / maxVal) * 100));
                return (
                  <View key={`${cf.month}_${idx}`} style={styles.cfRow}>
                    <Text style={styles.cfMonth} numberOfLines={1}>
                      {cf.month}
                    </Text>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.cfBarTrack}>
                        <View
                          style={[
                            styles.cfBarFill,
                            { width: `${inPct}%`, backgroundColor: Theme.colors.success },
                          ]}
                        />
                      </View>
                      <View style={styles.cfBarTrack}>
                        <View
                          style={[
                            styles.cfBarFill,
                            { width: `${outPct}%`, backgroundColor: Theme.colors.danger },
                          ]}
                        />
                      </View>
                    </View>
                    <View style={styles.cfValues}>
                      <Text style={[styles.cfValText, { color: Theme.colors.success }]}>
                        +{formatCompactCurrency(cf.cashIn || 0)}
                      </Text>
                      <Text style={[styles.cfValText, { color: Theme.colors.danger }]}>
                        -{formatCompactCurrency(cf.cashOut || 0)}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}

        {/* Expenses Breakdown */}
        {(expensesByCategory.length > 0 || recentExpenses.length > 0) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Expenses Breakdown</Text>
            {expensesByCategory.slice(0, 5).map((exp, idx) => {
              const pct =
                totalExpenseCatSum > 0 ? Math.round((exp.value / totalExpenseCatSum) * 100) : 0;
              return (
                <View key={`${exp.category}_${idx}`} style={styles.expCatRow}>
                  <View style={styles.expCatHeader}>
                    <Text style={styles.expCatName}>{exp.category}</Text>
                    <Text style={styles.expCatAmount}>
                      {formatCurrency(exp.value)} ({pct}%)
                    </Text>
                  </View>
                  <View style={styles.cfBarTrack}>
                    <View
                      style={[
                        styles.cfBarFill,
                        { width: `${pct}%`, backgroundColor: Theme.colors.purple },
                      ]}
                    />
                  </View>
                </View>
              );
            })}

            {recentExpenses.length > 0 && (
              <View style={styles.recentExpenseWrap}>
                <Text style={styles.subSectionLabel}>Recent Expense Vouchers</Text>
                {recentExpenses.slice(0, 4).map((re, idx) => (
                  <View key={`${re.id}_${idx}`} style={styles.recentExpenseRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.activityTitle} numberOfLines={1}>
                        {re.category}
                      </Text>
                      <Text style={styles.activityTime}>
                        {dayjs(re.date).format('DD MMM YYYY')} · #{re.id}
                      </Text>
                    </View>
                    <Text style={[styles.activityAmount, { color: Theme.colors.danger }]}>
                      {formatCurrency(re.amount)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Recent Cash & Bank Transactions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Cash &amp; Bank Transactions</Text>
          {recentPaymentsQuery.isPending ? (
            <View style={{ gap: 10 }}>
              <Skeleton height={48} borderRadius={Theme.radii.md} />
              <Skeleton height={48} borderRadius={Theme.radii.md} />
              <Skeleton height={48} borderRadius={Theme.radii.md} />
            </View>
          ) : recentPayments.length === 0 ? (
            <Text style={styles.emptyText}>No transactions found for this period.</Text>
          ) : (
            recentPayments.map((payment, index) => {
              const isIn = payment.type === 'In';
              return (
                <View key={`${payment.id}_${index}`} style={styles.activityItem}>
                  <View
                    style={[
                      styles.iconContainer,
                      { backgroundColor: isIn ? Theme.colors.successSoft : Theme.colors.dangerSoft },
                    ]}
                  >
                    <Ionicons
                      name={isIn ? 'arrow-down-outline' : 'arrow-up-outline'}
                      size={18}
                      color={isIn ? Theme.colors.success : Theme.colors.danger}
                    />
                  </View>
                  <View style={styles.activityContent}>
                    <Text style={styles.activityTitle} numberOfLines={1}>
                      {payment.party || 'Unknown'}
                    </Text>
                    <Text style={styles.activityTime}>
                      {dayjs(payment.date).format('DD MMM YYYY')} · #{payment.id}
                    </Text>
                  </View>
                  <View style={styles.amountContainer}>
                    <Text
                      style={[
                        styles.activityAmount,
                        { color: isIn ? Theme.colors.success : Theme.colors.danger },
                      ]}
                    >
                      {isIn ? '+' : '-'}
                      {formatCurrency(payment.amount)}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor:
                            payment.status === 'Completed'
                              ? Theme.colors.successSoft
                              : Theme.colors.warningSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          {
                            color:
                              payment.status === 'Completed'
                                ? Theme.colors.successDark
                                : Theme.colors.warningDark,
                          },
                        ]}
                      >
                        {payment.status}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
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
    paddingBottom: 96,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
    gap: 12,
  },
  greeting: {
    ...Theme.typography.h2,
    color: Theme.colors.text,
  },
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  orgBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Theme.radii.round,
    maxWidth: 160,
  },
  orgBadgeText: {
    fontSize: 12,
    fontWeight: '500',
    color: Theme.colors.textSecondary,
  },
  compactFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Theme.colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.radii.round,
    borderWidth: 1,
    borderColor: Theme.colors.primaryBorder,
    minHeight: 32,
  },
  compactFilterText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.primary,
  },
  profileBtn: {
    width: Theme.layout.minTouchTarget,
    height: Theme.layout.minTouchTarget,
    borderRadius: Theme.radii.round,
    backgroundColor: Theme.colors.surface,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    ...Theme.shadows.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: Theme.spacing.md,
  },
  skeletonCard: {
    width: '48.2%',
  },
  card: {
    width: '48.2%',
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    ...Theme.shadows.xs,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: Theme.radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '500',
    color: Theme.colors.textSecondary,
    marginBottom: 4,
  },
  cardValue: {
    fontSize: 18,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  chartSection: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    ...Theme.shadows.xs,
  },
  section: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    ...Theme.shadows.xs,
  },
  lowStockSection: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.warningSoft,
    borderLeftWidth: 3.5,
    borderLeftColor: Theme.colors.warning,
    ...Theme.shadows.xs,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.colors.text,
    marginBottom: 12,
  },
  sectionTitleInline: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.colors.primary,
  },
  toggleGroup: {
    flexDirection: 'row',
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.radii.sm,
    padding: 3,
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Theme.radii.xs,
  },
  toggleBtnActive: {
    backgroundColor: Theme.colors.surface,
    ...Theme.shadows.xs,
  },
  toggleBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  toggleBtnTextActive: {
    color: Theme.colors.primary,
  },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    gap: 10,
  },
  stockName: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  stockMeta: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  stockBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Theme.radii.round,
  },
  stockBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  legendRow: {
    flexDirection: 'row',
    gap: 14,
    marginBottom: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
  },
  cfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  cfMonth: {
    width: 48,
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  cfBarTrack: {
    height: 7,
    backgroundColor: Theme.colors.surfaceMuted,
    borderRadius: Theme.radii.round,
    overflow: 'hidden',
  },
  cfBarFill: {
    height: '100%',
    borderRadius: Theme.radii.round,
  },
  cfValues: {
    width: 58,
    alignItems: 'flex-end',
  },
  cfValText: {
    fontSize: 11,
    fontWeight: '600',
  },
  expCatRow: {
    marginBottom: 10,
  },
  expCatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  expCatName: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  expCatAmount: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  recentExpenseWrap: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
  },
  subSectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.colors.textSecondary,
    marginBottom: 8,
  },
  recentExpenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    gap: 12,
  },
  activityContent: {
    flex: 1,
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  activityTime: {
    fontSize: 12,
    color: Theme.colors.textMuted,
    marginTop: 2,
  },
  amountContainer: {
    alignItems: 'flex-end',
  },
  activityAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusBadge: {
    marginTop: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Theme.radii.round,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 14,
    color: Theme.colors.textMuted,
    textAlign: 'center',
    paddingVertical: 18,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: Theme.colors.glassDark,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: Theme.colors.surface,
    borderTopLeftRadius: Theme.radii.xl,
    borderTopRightRadius: Theme.radii.xl,
    padding: Theme.spacing.lg,
    paddingBottom: Theme.spacing.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  presetWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Theme.radii.round,
    backgroundColor: Theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  presetChipActive: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  presetChipText: {
    fontSize: 13,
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
    marginBottom: 16,
  },
  dateChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Theme.colors.surfaceMuted,
    padding: 12,
    borderRadius: Theme.radii.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  dateChipLabel: {
    fontSize: 11,
    color: Theme.colors.textMuted,
    fontWeight: '500',
  },
  dateChipValue: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.colors.text,
    marginTop: 2,
  },
  pickerWrapper: {
    marginBottom: 12,
  },
  pickerDoneBtn: {
    alignSelf: 'flex-end',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pickerDoneText: {
    color: Theme.colors.primary,
    fontWeight: '700',
    fontSize: 15,
  },
  applyBtn: {
    backgroundColor: Theme.colors.primary,
    height: 48,
    borderRadius: Theme.radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  applyBtnText: {
    color: Theme.colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
