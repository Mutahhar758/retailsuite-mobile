import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Theme } from '../../constants/theme';
import { usePermissions } from '../../hooks/usePermissions';

interface SetupCardProps {
  title: string;
  desc: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  softBg: string;
  onPress: () => void;
}

const SetupCard: React.FC<SetupCardProps> = ({ title, desc, icon, color, softBg, onPress }) => (
  <TouchableOpacity
    style={styles.card}
    activeOpacity={0.75}
    onPress={() => {
      Haptics.selectionAsync().catch(() => {});
      onPress();
    }}
  >
    <View style={[styles.iconContainer, { backgroundColor: softBg }]}>
      <Ionicons name={icon} size={26} color={color} />
    </View>
    <View style={styles.cardContent}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardDesc}>{desc}</Text>
    </View>
    <Ionicons name="chevron-forward" size={20} color={Theme.colors.textMuted} />
  </TouchableOpacity>
);

export default function SetupScreen() {
  const router = useRouter();
  const { hasPermission } = usePermissions();

  const showCustomers = hasPermission('View', 'Customers');
  const showVendors = hasPermission('View', 'Suppliers') || hasPermission('View', 'Vendors');
  const showProducts = hasPermission('View', 'InventoryItems');
  const noSetupVisible = !showCustomers && !showVendors && !showProducts;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Setup</Text>
          <Text style={styles.subtitle}>Manage master records &amp; catalog</Text>
        </View>

        {showCustomers && (
          <SetupCard
            title="Customers"
            desc="Manage your customer accounts & categories"
            icon="people-outline"
            color={Theme.colors.secondary}
            softBg={Theme.colors.secondarySoft}
            onPress={() => router.push('/customers')}
          />
        )}

        {showVendors && (
          <SetupCard
            title="Vendors"
            desc="Manage your supplier & vendor accounts"
            icon="business-outline"
            color={Theme.colors.primary}
            softBg={Theme.colors.primarySoft}
            onPress={() => router.push('/vendors')}
          />
        )}

        {showProducts && (
          <SetupCard
            title="Products"
            desc="Manage your inventory items, units & rates"
            icon="cube-outline"
            color={Theme.colors.purple}
            softBg={Theme.colors.purpleSoft}
            onPress={() => router.push('/products')}
          />
        )}

        {noSetupVisible && (
          <View style={styles.noAccessContainer}>
            <Ionicons name="lock-closed-outline" size={44} color={Theme.colors.textMuted} />
            <Text style={styles.noAccessText}>You do not have access to any setups.</Text>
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
    marginBottom: Theme.spacing.lg,
    marginTop: Theme.spacing.xs,
  },
  title: {
    ...Theme.typography.h2,
    color: Theme.colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: Theme.colors.textSecondary,
    marginTop: 3,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    padding: Theme.spacing.md,
    borderRadius: Theme.radii.lg,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    ...Theme.shadows.xs,
  },
  iconContainer: {
    width: 52,
    height: 52,
    borderRadius: Theme.radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardContent: {
    flex: 1,
    marginLeft: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  cardDesc: {
    fontSize: 13,
    color: Theme.colors.textSecondary,
    marginTop: 2,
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
