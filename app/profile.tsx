import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Switch,
  Platform,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Theme } from '../constants/theme';
import { useAuthStore } from '../store/authStore';
import { useAppStore } from '../store/appStore';
import { BiometricService } from '../services/biometricService';
import { useToast } from '../components/ui/ToastProvider';
import { AddLicenseModal } from '../components/AddLicenseModal';
import api from '../services/api';

export default function ProfileScreen() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const isBiometricEnabled = useAuthStore((s) => s.isBiometricEnabled);
  const setBiometricEnabled = useAuthStore((s) => s.setBiometricEnabled);

  const currentTenantIdentifier = useAppStore((s) => s.currentTenantIdentifier);
  const licenses = useAppStore((s) => s.licenses);
  const setCurrentTenant = useAppStore((s) => s.setCurrentTenant);
  const currentOrgName = useAppStore(
    (s) => s.licenses.find((l) => l.tenantIdentifier === s.currentTenantIdentifier)?.name
  );

  const toast = useToast();
  const router = useRouter();

  const [isBiometricSupported, setIsBiometricSupported] = useState(false);
  const [addOrgVisible, setAddOrgVisible] = useState(false);
  const [switchingOrg, setSwitchingOrg] = useState(false);
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [verifyPassword, setVerifyPassword] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);

  useEffect(() => {
    BiometricService.isSupported().then(setIsBiometricSupported).catch(() => {});
  }, []);

  const handleToggleBiometrics = async (value: boolean) => {
    if (!value) {
      const cleared = await BiometricService.clearCredentials();
      if (cleared) {
        setBiometricEnabled(false);
        toast.info('Biometric login disabled.');
      }
      return;
    }

    const supported = await BiometricService.isSupported();
    if (!supported) {
      toast.warning('Biometrics are not set up on this device.');
      return;
    }

    setVerifyPassword('');
    setPasswordModalVisible(true);
  };

  const handleVerifyPassword = async () => {
    if (!verifyPassword.trim()) {
      toast.warning('Please enter your password.');
      return;
    }

    setVerifyLoading(true);
    try {
      const username = user?.email;
      if (!username) {
        toast.error('Unable to retrieve your username.');
        setVerifyLoading(false);
        return;
      }

      const response = await api.post('/api/auth/login', {
        login: username,
        loginType: 'Username',
        password: verifyPassword,
      });

      const body = response.data?.body || response.data;
      if (body && (body.token || body.accessToken)) {
        const saved = await BiometricService.saveCredentials(
          username,
          verifyPassword,
          currentTenantIdentifier || ''
        );
        if (saved) {
          setBiometricEnabled(true);
          setPasswordModalVisible(false);
          setVerifyPassword('');
          toast.success('Biometric login enabled.');
        } else {
          toast.error('Failed to securely save credentials.');
        }
      } else {
        toast.error('Invalid response from server.');
      }
    } catch (error: any) {
      const errorMessage =
        error.response?.data?.metadata?.message || error.message || 'Incorrect password';
      toast.error(errorMessage);
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleSwitchOrganization = async (tenantId: string, orgName: string) => {
    if (tenantId === currentTenantIdentifier || switchingOrg) return;
    setSwitchingOrg(true);
    try {
      setCurrentTenant(tenantId);
      await useAuthStore.getState().loadProfileAndPermissions();
      toast.success(`Switched to ${orgName}`);
      router.replace('/(tabs)/dashboard');
    } catch {
      toast.error('Failed to switch organization.');
    } finally {
      setSwitchingOrg(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: () => {
          logout();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const username = user?.email?.split('@')[0] || 'Admin';
  const email = user?.email || 'admin@example.com';
  const roleLabel = user?.isOwner ? 'Owner' : user?.role || 'Staff';
  const appVersion = Constants.expoConfig?.version || '1.0.0';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Clean Top Bar with Back Button */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color={Theme.colors.text} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Profile &amp; Settings</Text>
        <View style={styles.backBtnSpacer} />
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Identity Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatarContainer}>
            <Text style={styles.avatarText}>{username.charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.nameText}>{username}</Text>
          <Text style={styles.emailText}>{email}</Text>
          <View style={styles.badgesRow}>
            <View style={styles.roleBadge}>
              <Ionicons name="shield-checkmark-outline" size={13} color={Theme.colors.primary} />
              <Text style={styles.roleBadgeText}>{roleLabel}</Text>
            </View>
            {currentOrgName ? (
              <View style={styles.orgBadge}>
                <Ionicons name="business-outline" size={13} color={Theme.colors.textSecondary} />
                <Text style={styles.orgBadgeText} numberOfLines={1}>
                  {currentOrgName}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Organizations Switcher */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Organization</Text>
            <TouchableOpacity onPress={() => setAddOrgVisible(true)}>
              <Text style={styles.addOrgLink}>+ Add New</Text>
            </TouchableOpacity>
          </View>
          {licenses.map((lic) => {
            const isActive = lic.tenantIdentifier === currentTenantIdentifier;
            return (
              <TouchableOpacity
                key={lic.tenantIdentifier}
                style={[styles.menuItem, isActive && styles.activeOrgRow]}
                disabled={switchingOrg}
                onPress={() => handleSwitchOrganization(lic.tenantIdentifier, lic.name)}
              >
                <View
                  style={[
                    styles.iconWrapper,
                    {
                      backgroundColor: isActive
                        ? Theme.colors.primarySoft
                        : Theme.colors.surfaceMuted,
                    },
                  ]}
                >
                  <Ionicons
                    name="business-outline"
                    size={20}
                    color={isActive ? Theme.colors.primary : Theme.colors.textSecondary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuText} numberOfLines={1}>
                    {lic.name}
                  </Text>
                  <Text style={styles.menuSubtext}>
                    {isActive ? 'Active workspace' : 'Tap to switch'}
                  </Text>
                </View>
                {switchingOrg && isActive ? (
                  <ActivityIndicator size="small" color={Theme.colors.primary} />
                ) : isActive ? (
                  <Ionicons name="checkmark-circle" size={20} color={Theme.colors.primary} />
                ) : (
                  <Ionicons name="swap-horizontal-outline" size={18} color={Theme.colors.textMuted} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Security Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Security</Text>
          <View style={styles.menuItem}>
            <View style={[styles.iconWrapper, { backgroundColor: Theme.colors.primarySoft }]}>
              <Ionicons name="finger-print-outline" size={20} color={Theme.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuText}>Biometric Login</Text>
              <Text style={styles.menuSubtext}>Use fingerprint or Face ID for faster sign-in</Text>
            </View>
            {isBiometricSupported ? (
              <Switch
                value={isBiometricEnabled}
                onValueChange={handleToggleBiometrics}
                trackColor={{ false: Theme.colors.border, true: Theme.colors.primary }}
                thumbColor={
                  Platform.OS === 'ios'
                    ? undefined
                    : isBiometricEnabled
                    ? Theme.colors.white
                    : Theme.colors.surfaceMuted
                }
              />
            ) : (
              <Text style={styles.disabledText}>Unavailable</Text>
            )}
          </View>
        </View>

        {/* Logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={Theme.colors.danger} />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <Text style={styles.versionText}>Retail Suite v{appVersion}</Text>
      </ScrollView>

      {/* Biometric Password Verification Modal */}
      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPasswordModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Verify Password</Text>
            <Text style={styles.modalSubtitle}>
              Enter your current password to securely enable biometric login.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Password"
              placeholderTextColor={Theme.colors.textMuted}
              secureTextEntry
              value={verifyPassword}
              onChangeText={setVerifyPassword}
              autoFocus
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setPasswordModalVisible(false)}
                disabled={verifyLoading}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleVerifyPassword}
                disabled={verifyLoading}
              >
                {verifyLoading ? (
                  <ActivityIndicator size="small" color={Theme.colors.white} />
                ) : (
                  <Text style={styles.modalConfirmText}>Enable</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <AddLicenseModal visible={addOrgVisible} onClose={() => setAddOrgVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Theme.spacing.md,
    height: Theme.layout.headerHeight,
    backgroundColor: Theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
  },
  backBtn: {
    width: Theme.layout.minTouchTarget,
    height: Theme.layout.minTouchTarget,
    borderRadius: Theme.radii.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnSpacer: {
    width: Theme.layout.minTouchTarget,
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: Theme.spacing.md,
    paddingBottom: 40,
  },
  profileCard: {
    alignItems: 'center',
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.lg,
    marginBottom: Theme.spacing.md,
    borderWidth: 1,
    borderColor: Theme.colors.borderSubtle,
    ...Theme.shadows.xs,
  },
  avatarContainer: {
    width: 72,
    height: 72,
    borderRadius: Theme.radii.round,
    backgroundColor: Theme.colors.primarySoft,
    borderWidth: 2,
    borderColor: Theme.colors.primaryBorder,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: '700',
    color: Theme.colors.primary,
  },
  nameText: {
    fontSize: 20,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  emailText: {
    fontSize: 14,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Theme.radii.round,
  },
  roleBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.primary,
  },
  orgBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Theme.colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Theme.radii.round,
    maxWidth: 200,
  },
  orgBadgeText: {
    fontSize: 12,
    fontWeight: '500',
    color: Theme.colors.textSecondary,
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
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  addOrgLink: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.colors.primary,
  },
  activeOrgRow: {
    backgroundColor: Theme.colors.primarySoft + '45',
    borderRadius: Theme.radii.md,
    paddingHorizontal: 8,
    marginHorizontal: -8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.borderSubtle,
    minHeight: 54,
  },
  prefBlock: {
    paddingVertical: 6,
    marginBottom: 8,
  },
  prefHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.surfaceMuted,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  segmentBtnActive: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.colors.textSecondary,
  },
  segmentTextActive: {
    color: Theme.colors.white,
  },
  iconWrapper: {
    width: 38,
    height: 38,
    borderRadius: Theme.radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuText: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  menuSubtext: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  disabledText: {
    fontSize: 12,
    color: Theme.colors.textMuted,
    fontWeight: '500',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Theme.colors.dangerSoft,
    borderRadius: Theme.radii.md,
    height: 48,
    marginTop: 4,
    borderWidth: 1,
    borderColor: Theme.colors.danger + '30',
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.colors.danger,
  },
  versionText: {
    textAlign: 'center',
    fontSize: 12,
    color: Theme.colors.textMuted,
    marginTop: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Theme.colors.glassDark,
    justifyContent: 'center',
    padding: Theme.spacing.lg,
  },
  modalCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.radii.lg,
    padding: Theme.spacing.lg,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  modalSubtitle: {
    fontSize: 14,
    color: Theme.colors.textSecondary,
    marginTop: 6,
    marginBottom: 16,
  },
  modalInput: {
    height: 46,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.md,
    paddingHorizontal: 14,
    fontSize: 15,
    color: Theme.colors.text,
    backgroundColor: Theme.colors.surfaceSubtle,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    height: 44,
    justifyContent: 'center',
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.surfaceMuted,
  },
  modalCancelText: {
    color: Theme.colors.textSecondary,
    fontWeight: '600',
  },
  modalConfirmBtn: {
    paddingHorizontal: 20,
    height: 44,
    justifyContent: 'center',
    borderRadius: Theme.radii.md,
    backgroundColor: Theme.colors.primary,
    minWidth: 86,
    alignItems: 'center',
  },
  modalConfirmText: {
    color: Theme.colors.white,
    fontWeight: '700',
  },
});
