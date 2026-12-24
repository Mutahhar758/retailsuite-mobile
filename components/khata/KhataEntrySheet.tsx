import React, { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import dayjs from 'dayjs';
import { Theme } from '../../constants/theme';
import { useDebounce } from '../../hooks/useDebounce';
import { ChartOfAccountHeadDto } from '../../services/chartOfAccountService';
import {
  KhataLedgerEntryDto,
  KhataPartyDto,
  formatKhataAmount,
  khataService,
} from '../../services/khataService';
import { receiptService } from '../../services/receiptService';
import { paymentService } from '../../services/paymentService';
import { journalVoucherService } from '../../services/journalVoucherService';
import {
  AttachableVoucherType,
  VoucherAttachmentDto,
  voucherAttachmentService,
} from '../../services/voucherAttachmentService';
import { extractErrorMessage } from '../../services/api';

export type KhataEntryDirection = 'IN' | 'OUT' | 'TRANSFER';
type TransferFlow = 'FROM_CURRENT' | 'TO_CURRENT';

interface LocalAttachment {
  id: string;
  uri: string;
  fileName: string;
  mimeType?: string;
}

const MAX_ATTACHMENTS = 2;

interface KhataEntrySheetProps {
  visible: boolean;
  direction: KhataEntryDirection;
  partyAccountId: string;
  partyTitle: string;
  currentBalance: number;
  cashBankAccounts: ChartOfAccountHeadDto[];
  defaultCashBankAccountId: string;
  parties: KhataPartyDto[];
  editingEntry?: KhataLedgerEntryDto | null;
  canDelete?: boolean;
  onClose: () => void;
  onSaved: (selectedCashBankId?: string) => void;
}

export const KhataEntrySheet: React.FC<KhataEntrySheetProps> = ({
  visible,
  direction,
  partyAccountId,
  partyTitle,
  currentBalance,
  cashBankAccounts,
  defaultCashBankAccountId,
  parties,
  editingEntry,
  canDelete = true,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(editingEntry);
  const isTransfer = direction === 'TRANSFER';
  const isIn = direction === 'IN';
  const vType: AttachableVoucherType = isTransfer ? 'JV' : isIn ? 'RV' : 'PV';

  const [amountText, setAmountText] = useState('');
  const [cashBankId, setCashBankId] = useState(defaultCashBankAccountId);
  const [showCashBankPicker, setShowCashBankPicker] = useState(false);

  // Party-to-party transfer state
  const [transferFlow, setTransferFlow] = useState<TransferFlow>('FROM_CURRENT');
  const [counterpartPartyId, setCounterpartPartyId] = useState('');
  const [showPartyPicker, setShowPartyPicker] = useState(false);
  const [partySearch, setPartySearch] = useState('');

  // Date & remarks
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [remarks, setRemarks] = useState('');

  // Attachments state
  const [savedAttachments, setSavedAttachments] = useState<VoucherAttachmentDto[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<LocalAttachment[]>([]);
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<number | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const debouncedPartySearch = useDebounce(partySearch, 180);

  const otherParties = useMemo(() => {
    const q = debouncedPartySearch.trim().toLowerCase();
    return parties.filter((p) => {
      if (p.accountId === partyAccountId) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        p.accountId.toLowerCase().includes(q)
      );
    });
  }, [parties, partyAccountId, debouncedPartySearch]);

  const selectedCounterpartParty = useMemo(
    () => parties.find((p) => p.accountId === counterpartPartyId) || null,
    [parties, counterpartPartyId]
  );

  const selectedCounterpartTitle =
    selectedCounterpartParty?.title ||
    (isEdit && editingEntry?.counterpartAccountId === counterpartPartyId
      ? editingEntry.counterpartTitle
      : '') ||
    'Select Party';

  const loadExistingAttachments = async (type: AttachableVoucherType, voucherNo: string) => {
    setLoadingAttachments(true);
    try {
      const list = await voucherAttachmentService.getAttachments(type, voucherNo);
      setSavedAttachments(list || []);
    } catch {
      setSavedAttachments([]);
    } finally {
      setLoadingAttachments(false);
    }
  };

  const initForm = () => {
    setShowCashBankPicker(false);
    setShowPartyPicker(false);
    setShowDatePicker(false);
    setPartySearch('');
    setPendingAttachments([]);
    setSavedAttachments([]);
    setPreviewUri(null);

    if (editingEntry) {
      const existingAmt = editingEntry.cr > 0 ? editingEntry.cr : editingEntry.dr;
      setAmountText(String(existingAmt));
      const parsedDate = dayjs(editingEntry.vDate);
      setDate(parsedDate.isValid() ? parsedDate.toDate() : new Date());
      setRemarks(editingEntry.remarks || '');

      if (editingEntry.vType === 'JV') {
        // Cr on current party => current party paid counterpart (FROM_CURRENT)
        // Dr on current party => counterpart paid current party (TO_CURRENT)
        setTransferFlow(editingEntry.cr > 0 ? 'FROM_CURRENT' : 'TO_CURRENT');
        setCounterpartPartyId(editingEntry.counterpartAccountId || '');
        loadExistingAttachments('JV', editingEntry.voucherNo);
      } else {
        setCashBankId(editingEntry.counterpartAccountId || defaultCashBankAccountId);
        loadExistingAttachments(editingEntry.vType === 'RV' ? 'RV' : 'PV', editingEntry.voucherNo);
      }
    } else {
      setAmountText('');
      setCashBankId(defaultCashBankAccountId);
      setTransferFlow('FROM_CURRENT');
      setCounterpartPartyId('');
      setDate(new Date());
      setRemarks('');
    }
  };

  const parsedAmount = parseFloat(amountText.replace(/,/g, '')) || 0;

  // Memoized live balance preview for current party
  const previewBalance = useMemo((): number => {
    let base = currentBalance;
    if (editingEntry) {
      base -= editingEntry.dr - editingEntry.cr;
    }
    if (isTransfer) {
      return transferFlow === 'FROM_CURRENT' ? base - parsedAmount : base + parsedAmount;
    }
    return isIn ? base - parsedAmount : base + parsedAmount;
  }, [currentBalance, editingEntry, isTransfer, transferFlow, isIn, parsedAmount]);

  // Memoized live balance preview for counterpart party (in transfer mode)
  const counterpartPreviewBalance = useMemo((): number | null => {
    if (!isTransfer || !selectedCounterpartParty) return null;
    let base = selectedCounterpartParty.balance;
    if (
      editingEntry &&
      editingEntry.vType === 'JV' &&
      editingEntry.counterpartAccountId === selectedCounterpartParty.accountId
    ) {
      base += editingEntry.dr - editingEntry.cr;
    }
    return transferFlow === 'FROM_CURRENT' ? base + parsedAmount : base - parsedAmount;
  }, [isTransfer, selectedCounterpartParty, editingEntry, transferFlow, parsedAmount]);

  const selectedCashBankTitle =
    cashBankAccounts.find((a) => a.account === cashBankId)?.title || 'Select Cash/Bank';

  const totalAttachmentCount = savedAttachments.length + pendingAttachments.length;
  const remainingAttachmentSlots = Math.max(0, MAX_ATTACHMENTS - totalAttachmentCount);

  const handleTakePhoto = async () => {
    if (remainingAttachmentSlots <= 0) {
      Alert.alert('Limit Reached', `Maximum ${MAX_ATTACHMENTS} attachments are allowed per entry.`);
      return;
    }
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Camera permission is required to capture an attachment.');
      return;
    }
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const rawName = asset.fileName || asset.uri.split('/').pop() || `khata_${Date.now()}.jpg`;
        setPendingAttachments((prev) => [
          ...prev,
          {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            uri: asset.uri,
            fileName: rawName,
            mimeType: asset.mimeType || undefined,
          },
        ]);
      }
    } catch (err) {
      Alert.alert('Error', extractErrorMessage(err));
    }
  };

  const handlePickFromGallery = async () => {
    if (remainingAttachmentSlots <= 0) {
      Alert.alert('Limit Reached', `Maximum ${MAX_ATTACHMENTS} attachments are allowed per entry.`);
      return;
    }
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'Gallery permission is required to pick an attachment.');
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: remainingAttachmentSlots > 1,
        selectionLimit: remainingAttachmentSlots,
        quality: 0.8,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const picked = result.assets.slice(0, remainingAttachmentSlots).map((asset, idx) => ({
          id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
          uri: asset.uri,
          fileName:
            asset.fileName || asset.uri.split('/').pop() || `khata_${Date.now()}_${idx}.jpg`,
          mimeType: asset.mimeType || undefined,
        }));
        setPendingAttachments((prev) => [...prev, ...picked]);
      }
    } catch (err) {
      Alert.alert('Error', extractErrorMessage(err));
    }
  };

  const handleRemovePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDeleteSavedAttachment = (att: VoucherAttachmentDto) => {
    if (!editingEntry) return;
    Alert.alert('Remove Attachment?', `Delete "${att.fileName}" from this entry?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeletingAttachmentId(att.id);
          try {
            await voucherAttachmentService.deleteAttachment(vType, editingEntry.voucherNo, att.id);
            setSavedAttachments((prev) => prev.filter((a) => a.id !== att.id));
          } catch (err) {
            Alert.alert('Error', extractErrorMessage(err));
          } finally {
            setDeletingAttachmentId(null);
          }
        },
      },
    ]);
  };

  const handleOpenAttachment = (uri?: string | null, fileName?: string) => {
    if (!uri) return;
    const isPdf = (fileName || '').toLowerCase().endsWith('.pdf');
    if (isPdf) {
      Linking.openURL(uri).catch(() => Alert.alert('Error', 'Unable to open attachment.'));
      return;
    }
    setPreviewUri(uri);
  };

  const uploadPendingAttachments = async (
    targetType: AttachableVoucherType,
    voucherNo: string
  ): Promise<string | null> => {
    if (pendingAttachments.length === 0) return null;
    try {
      for (const file of pendingAttachments) {
        await voucherAttachmentService.uploadAndAttach(targetType, voucherNo, {
          uri: file.uri,
          fileName: file.fileName,
          mimeType: file.mimeType,
        });
      }
      return null;
    } catch (err) {
      return extractErrorMessage(err);
    }
  };

  const handleSave = async () => {
    if (parsedAmount <= 0) {
      Alert.alert('Enter Amount', 'Please enter an amount greater than 0.');
      return;
    }
    if (isTransfer) {
      if (!counterpartPartyId) {
        Alert.alert('Party Required', 'Please select the other party for this transfer.');
        return;
      }
      if (counterpartPartyId === partyAccountId) {
        Alert.alert('Invalid Party', 'Please select a different party to transfer with.');
        return;
      }
    } else if (!cashBankId) {
      Alert.alert('Cash/Bank Required', 'Please select a Cash or Bank account.');
      return;
    }

    setSaving(true);
    try {
      const dateStr = dayjs(date).format('YYYY-MM-DD');
      const trimmedRemarks = remarks.trim() || undefined;
      let targetVoucherNo = editingEntry?.voucherNo || '';

      if (isTransfer) {
        const drAccount =
          transferFlow === 'FROM_CURRENT' ? counterpartPartyId : partyAccountId;
        const crAccount =
          transferFlow === 'FROM_CURRENT' ? partyAccountId : counterpartPartyId;

        if (isEdit && editingEntry) {
          const existingLines = await journalVoucherService.getDetail(editingEntry.voucherNo);
          const first = existingLines[0];
          const updatedLines = existingLines.map((l) =>
            l.seq === editingEntry.vSeq
              ? {
                  seq: l.seq,
                  drAccount,
                  crAccount,
                  amount: parsedAmount,
                  remarks: trimmedRemarks,
                }
              : {
                  seq: l.seq,
                  drAccount: l.drAccountId,
                  crAccount: l.crAccountId,
                  amount: l.amount,
                  remarks: l.remarks || undefined,
                }
          );

          await journalVoucherService.update(editingEntry.voucherNo, {
            date: dateStr,
            narration: first?.narrationId || undefined,
            lines:
              updatedLines.length > 0
                ? updatedLines
                : [
                    {
                      seq: editingEntry.vSeq || 1,
                      drAccount,
                      crAccount,
                      amount: parsedAmount,
                      remarks: trimmedRemarks,
                    },
                  ],
          });
        } else {
          targetVoucherNo = await journalVoucherService.create({
            date: dateStr,
            lines: [
              {
                seq: 1,
                drAccount,
                crAccount,
                amount: parsedAmount,
                remarks: trimmedRemarks,
              },
            ],
          });
        }
      } else if (isEdit && editingEntry) {
        // Load full voucher details so multi-line vouchers (e.g. Bulk Receipts) preserve other lines
        if (isIn) {
          const existingLines = await receiptService.getDetail(editingEntry.voucherNo);
          const first = existingLines[0];
          const updatedLines = existingLines.map((l) =>
            l.seq === editingEntry.vSeq
              ? {
                  seq: l.seq,
                  account: partyAccountId,
                  amount: parsedAmount,
                  checkNum: l.checkNum || undefined,
                  checkDate: l.checkDate || undefined,
                  remarks: trimmedRemarks,
                }
              : {
                  seq: l.seq,
                  account: l.accountId,
                  amount: l.amount,
                  checkNum: l.checkNum || undefined,
                  checkDate: l.checkDate || undefined,
                  remarks: l.remarks || undefined,
                }
          );

          await receiptService.update(editingEntry.voucherNo, {
            date: dateStr,
            clearingDate: first?.clearingDate || undefined,
            cashBankAccount: cashBankId,
            narration: first?.narrationId || undefined,
            lines:
              updatedLines.length > 0
                ? updatedLines
                : [
                    {
                      seq: editingEntry.vSeq || 1,
                      account: partyAccountId,
                      amount: parsedAmount,
                      remarks: trimmedRemarks,
                    },
                  ],
          });
        } else {
          const existingLines = await paymentService.getDetail(editingEntry.voucherNo);
          const first = existingLines[0];
          const updatedLines = existingLines.map((l) =>
            l.seq === editingEntry.vSeq
              ? {
                  seq: l.seq,
                  account: partyAccountId,
                  amount: parsedAmount,
                  checkNum: l.checkNum || undefined,
                  checkDate: l.checkDate || undefined,
                  remarks: trimmedRemarks,
                }
              : {
                  seq: l.seq,
                  account: l.accountId,
                  amount: l.amount,
                  checkNum: l.checkNum || undefined,
                  checkDate: l.checkDate || undefined,
                  remarks: l.remarks || undefined,
                }
          );

          await paymentService.update(editingEntry.voucherNo, {
            date: dateStr,
            clearingDate: first?.clearingDate || undefined,
            cashBankAccount: cashBankId,
            narration: first?.narrationId || undefined,
            lines:
              updatedLines.length > 0
                ? updatedLines
                : [
                    {
                      seq: editingEntry.vSeq || 1,
                      account: partyAccountId,
                      amount: parsedAmount,
                      remarks: trimmedRemarks,
                    },
                  ],
          });
        }
      } else {
        if (isIn) {
          targetVoucherNo = await receiptService.create({
            date: dateStr,
            cashBankAccount: cashBankId,
            lines: [
              {
                seq: 1,
                account: partyAccountId,
                amount: parsedAmount,
                remarks: trimmedRemarks,
              },
            ],
          });
        } else {
          targetVoucherNo = await paymentService.create({
            date: dateStr,
            cashBankAccount: cashBankId,
            lines: [
              {
                seq: 1,
                account: partyAccountId,
                amount: parsedAmount,
                remarks: trimmedRemarks,
              },
            ],
          });
        }
      }

      if (!isTransfer) {
        await khataService.setSavedCashBankAccount(cashBankId);
      }

      if (targetVoucherNo && pendingAttachments.length > 0) {
        const attachErr = await uploadPendingAttachments(vType, targetVoucherNo);
        if (attachErr) {
          Alert.alert(
            'Entry Saved',
            `The entry was saved, but uploading an attachment failed: ${attachErr}`
          );
        }
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSaved(isTransfer ? undefined : cashBankId);
    } catch (err) {
      Alert.alert('Error', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingEntry) return;
    const voucherLabel = `${editingEntry.vType}-${editingEntry.voucherNo}`;
    Alert.alert(
      'Delete Entry?',
      editingEntry.isMultiLineVoucher
        ? `This will remove only ${partyTitle}'s line from ${voucherLabel}. Other entries in the voucher will not be affected.`
        : `Are you sure you want to delete ${voucherLabel}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              if (isTransfer) {
                if (editingEntry.isMultiLineVoucher) {
                  await journalVoucherService.deleteLine(
                    editingEntry.voucherNo,
                    editingEntry.vSeq
                  );
                } else {
                  await journalVoucherService.delete(editingEntry.voucherNo);
                }
              } else if (isIn) {
                if (editingEntry.isMultiLineVoucher) {
                  await receiptService.deleteLine(editingEntry.voucherNo, editingEntry.vSeq);
                } else {
                  await receiptService.delete(editingEntry.voucherNo);
                }
              } else {
                if (editingEntry.isMultiLineVoucher) {
                  await paymentService.deleteLine(editingEntry.voucherNo, editingEntry.vSeq);
                } else {
                  await paymentService.delete(editingEntry.voucherNo);
                }
              }
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              onSaved(isTransfer ? undefined : cashBankId);
            } catch (err) {
              Alert.alert('Error', extractErrorMessage(err));
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  const accentColor = isTransfer
    ? Theme.colors.primary
    : isIn
    ? Theme.colors.success
    : Theme.colors.danger;
  const accentBg = accentColor + '18';

  const badgeLabel = isTransfer
    ? 'Party Transfer'
    : isIn
    ? 'IN — You Got'
    : 'OUT — You Gave';

  const voucherMetaLabel =
    isEdit && editingEntry
      ? `${editingEntry.vType}-${editingEntry.voucherNo}`
      : isTransfer
      ? 'Journal (JV)'
      : isIn
      ? 'Receipt (RV)'
      : 'Payment (PV)';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onShow={initForm}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={[styles.directionBadge, { backgroundColor: accentBg }]}>
                <Text style={[styles.directionBadgeText, { color: accentColor }]}>
                  {badgeLabel}
                </Text>
              </View>
              <Text style={styles.voucherMeta}>{voucherMetaLabel}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={Theme.colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.sheetScroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Transfer Direction Toggle (only in Party-to-Party Transfer mode) */}
            {isTransfer && (
              <View style={styles.transferFlowBox}>
                <TouchableOpacity
                  style={[
                    styles.flowTab,
                    transferFlow === 'FROM_CURRENT' && styles.flowTabActive,
                  ]}
                  onPress={() => setTransferFlow('FROM_CURRENT')}
                >
                  <Ionicons
                    name="arrow-forward-outline"
                    size={14}
                    color={
                      transferFlow === 'FROM_CURRENT'
                        ? Theme.colors.white
                        : Theme.colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.flowTabText,
                      transferFlow === 'FROM_CURRENT' && styles.flowTabTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    From {partyTitle}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.flowTab,
                    transferFlow === 'TO_CURRENT' && styles.flowTabActive,
                  ]}
                  onPress={() => setTransferFlow('TO_CURRENT')}
                >
                  <Ionicons
                    name="arrow-back-outline"
                    size={14}
                    color={
                      transferFlow === 'TO_CURRENT'
                        ? Theme.colors.white
                        : Theme.colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.flowTabText,
                      transferFlow === 'TO_CURRENT' && styles.flowTabTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    To {partyTitle}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {isTransfer && (
              <Text style={styles.transferHint}>
                {transferFlow === 'FROM_CURRENT'
                  ? `${partyTitle} pays / transfers to ${
                      selectedCounterpartParty ? selectedCounterpartTitle : 'other party'
                    }`
                  : `${
                      selectedCounterpartParty ? selectedCounterpartTitle : 'Other party'
                    } pays / transfers to ${partyTitle}`}
              </Text>
            )}

            {/* Big Amount Input */}
            <View style={[styles.amountBox, { borderColor: accentColor + '80' }]}>
              <Text style={styles.currencyPrefix}>Rs</Text>
              <TextInput
                style={styles.amountInput}
                placeholder="0"
                placeholderTextColor="#CBD5E0"
                keyboardType="decimal-pad"
                value={amountText}
                onChangeText={setAmountText}
                autoFocus={!isTransfer}
              />
            </View>

            {/* Live Balance Preview */}
            <View style={styles.previewCard}>
              <View style={styles.previewRow}>
                <Text style={styles.previewLabel} numberOfLines={1}>
                  {isTransfer ? `${partyTitle} Balance` : 'New Balance Preview'}
                </Text>
                <Text
                  style={[
                    styles.previewValue,
                    {
                      color:
                        previewBalance > 0
                          ? Theme.colors.success
                          : previewBalance < 0
                          ? Theme.colors.danger
                          : Theme.colors.textSecondary,
                    },
                  ]}
                >
                  {formatKhataAmount(previewBalance)}{' '}
                  {previewBalance > 0
                    ? '(Get)'
                    : previewBalance < 0
                    ? '(Give)'
                    : '(Settled)'}
                </Text>
              </View>

              {isTransfer && counterpartPreviewBalance !== null && (
                <View style={[styles.previewRow, styles.previewRowDivider]}>
                  <Text style={styles.previewLabel} numberOfLines={1}>
                    {selectedCounterpartTitle} Balance
                  </Text>
                  <Text
                    style={[
                      styles.previewValue,
                      {
                        color:
                          counterpartPreviewBalance > 0
                            ? Theme.colors.success
                            : counterpartPreviewBalance < 0
                            ? Theme.colors.danger
                            : Theme.colors.textSecondary,
                      },
                    ]}
                  >
                    {formatKhataAmount(counterpartPreviewBalance)}{' '}
                    {counterpartPreviewBalance > 0
                      ? '(Get)'
                      : counterpartPreviewBalance < 0
                      ? '(Give)'
                      : '(Settled)'}
                  </Text>
                </View>
              )}
            </View>

            {/* Counterpart (Cash/Bank or Party) & Date Pills */}
            <View style={styles.pillsRow}>
              {isTransfer ? (
                <TouchableOpacity
                  style={styles.selectorPill}
                  onPress={() => setShowPartyPicker((prev) => !prev)}
                >
                  <Ionicons name="people-outline" size={16} color={Theme.colors.primary} />
                  <Text
                    style={[
                      styles.selectorPillText,
                      !counterpartPartyId && { color: Theme.colors.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {selectedCounterpartTitle}
                  </Text>
                  <Ionicons
                    name={showPartyPicker ? 'chevron-up' : 'chevron-down'}
                    size={15}
                    color={Theme.colors.textSecondary}
                  />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={styles.selectorPill}
                  onPress={() => setShowCashBankPicker((prev) => !prev)}
                >
                  <Ionicons name="wallet-outline" size={16} color={Theme.colors.primary} />
                  <Text style={styles.selectorPillText} numberOfLines={1}>
                    {selectedCashBankTitle}
                  </Text>
                  <Ionicons
                    name={showCashBankPicker ? 'chevron-up' : 'chevron-down'}
                    size={15}
                    color={Theme.colors.textSecondary}
                  />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.selectorPill, styles.datePill]}
                onPress={() => setShowDatePicker(true)}
              >
                <Ionicons name="calendar-outline" size={16} color={Theme.colors.primary} />
                <Text style={styles.selectorPillText}>{dayjs(date).format('DD MMM YY')}</Text>
              </TouchableOpacity>
            </View>

            {/* Inline Cash/Bank Account Picker */}
            {!isTransfer && showCashBankPicker && (
              <View style={styles.pickerContainer}>
                <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
                  {cashBankAccounts.map((acc) => {
                    const selected = acc.account === cashBankId;
                    return (
                      <TouchableOpacity
                        key={acc.account}
                        style={[styles.pickerItem, selected && styles.pickerItemSelected]}
                        onPress={() => {
                          setCashBankId(acc.account);
                          setShowCashBankPicker(false);
                        }}
                      >
                        <Text
                          style={[
                            styles.pickerItemText,
                            selected && styles.pickerItemTextSelected,
                          ]}
                        >
                          {acc.title}
                        </Text>
                        {selected && (
                          <Ionicons name="checkmark" size={18} color={Theme.colors.primary} />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Inline Searchable Party Picker */}
            {isTransfer && showPartyPicker && (
              <View style={styles.partyPickerContainer}>
                <View style={styles.partySearchRow}>
                  <Ionicons name="search-outline" size={15} color={Theme.colors.textSecondary} />
                  <TextInput
                    style={styles.partySearchInput}
                    placeholder="Search party name or phone..."
                    placeholderTextColor="#A0AEC0"
                    value={partySearch}
                    onChangeText={setPartySearch}
                  />
                  {partySearch.length > 0 && (
                    <TouchableOpacity onPress={() => setPartySearch('')}>
                      <Ionicons
                        name="close-circle"
                        size={16}
                        color={Theme.colors.textSecondary}
                      />
                    </TouchableOpacity>
                  )}
                </View>

                <ScrollView
                  style={styles.partyPickerScroll}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                >
                  {otherParties.length === 0 ? (
                    <Text style={styles.emptyPickerText}>No matching parties found</Text>
                  ) : (
                    otherParties.slice(0, 40).map((p) => {
                      const selected = p.accountId === counterpartPartyId;
                      return (
                        <TouchableOpacity
                          key={p.accountId}
                          style={[styles.pickerItem, selected && styles.pickerItemSelected]}
                          onPress={() => {
                            setCounterpartPartyId(p.accountId);
                            setShowPartyPicker(false);
                          }}
                        >
                          <View style={styles.partyPickerInfo}>
                            <Text
                              style={[
                                styles.pickerItemText,
                                selected && styles.pickerItemTextSelected,
                              ]}
                              numberOfLines={1}
                            >
                              {p.title}
                            </Text>
                            <Text style={styles.partyPickerMeta}>
                              {p.partyType} · {formatKhataAmount(p.balance)}{' '}
                              {p.balance > 0 ? 'Dr' : p.balance < 0 ? 'Cr' : ''}
                            </Text>
                          </View>
                          {selected && (
                            <Ionicons name="checkmark" size={18} color={Theme.colors.primary} />
                          )}
                        </TouchableOpacity>
                      );
                    })
                  )}
                  {otherParties.length > 40 && (
                    <Text style={styles.emptyPickerText}>
                      Showing first 40 of {otherParties.length} parties. Type to filter...
                    </Text>
                  )}
                </ScrollView>
              </View>
            )}

            {showDatePicker && (
              <DateTimePicker
                value={date}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(_, selectedDate) => {
                  setShowDatePicker(Platform.OS === 'ios');
                  if (selectedDate) setDate(selectedDate);
                }}
              />
            )}

            {/* Optional Note */}
            <TextInput
              style={styles.noteInput}
              placeholder="Add note / remarks (optional)"
              placeholderTextColor="#A0AEC0"
              value={remarks}
              onChangeText={setRemarks}
              returnKeyType="done"
            />

            {/* Attachments Section */}
            <View style={styles.attachmentsBox}>
              <View style={styles.attachmentsHeader}>
                <View style={styles.attachmentsTitleRow}>
                  <Ionicons name="attach-outline" size={16} color={Theme.colors.primary} />
                  <Text style={styles.attachmentsLabel}>
                    Attachments ({totalAttachmentCount}/{MAX_ATTACHMENTS})
                  </Text>
                </View>

                {remainingAttachmentSlots > 0 && (
                  <View style={styles.attachBtnRow}>
                    <TouchableOpacity
                      style={styles.attachActionBtn}
                      onPress={handleTakePhoto}
                      disabled={saving}
                    >
                      <Ionicons name="camera-outline" size={14} color={Theme.colors.primary} />
                      <Text style={styles.attachActionText}>Camera</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.attachActionBtn}
                      onPress={handlePickFromGallery}
                      disabled={saving}
                    >
                      <Ionicons name="images-outline" size={14} color={Theme.colors.primary} />
                      <Text style={styles.attachActionText}>Gallery</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {loadingAttachments ? (
                <View style={styles.attLoadingRow}>
                  <ActivityIndicator size="small" color={Theme.colors.primary} />
                  <Text style={styles.attLoadingText}>Loading attachments...</Text>
                </View>
              ) : totalAttachmentCount > 0 ? (
                <View style={styles.thumbRow}>
                  {savedAttachments.map((att) => {
                    const uri = att.fileUrl || att.downloadUrl;
                    const isDeletingThis = deletingAttachmentId === att.id;
                    return (
                      <View key={`saved-${att.id}`} style={styles.thumbCard}>
                        <TouchableOpacity
                          style={styles.thumbTouchable}
                          onPress={() => handleOpenAttachment(uri, att.fileName)}
                          activeOpacity={0.8}
                        >
                          {uri ? (
                            <Image source={{ uri }} style={styles.thumbImage} />
                          ) : (
                            <View style={styles.thumbPlaceholder}>
                              <Ionicons
                                name="document-outline"
                                size={22}
                                color={Theme.colors.textSecondary}
                              />
                            </View>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.thumbRemoveBtn}
                          onPress={() => handleDeleteSavedAttachment(att)}
                          disabled={isDeletingThis || saving}
                        >
                          {isDeletingThis ? (
                            <ActivityIndicator size="small" color={Theme.colors.white} />
                          ) : (
                            <Ionicons name="close" size={12} color={Theme.colors.white} />
                          )}
                        </TouchableOpacity>
                      </View>
                    );
                  })}

                  {pendingAttachments.map((att) => (
                    <View key={`pending-${att.id}`} style={styles.thumbCard}>
                      <TouchableOpacity
                        style={styles.thumbTouchable}
                        onPress={() => handleOpenAttachment(att.uri, att.fileName)}
                        activeOpacity={0.8}
                      >
                        <Image source={{ uri: att.uri }} style={styles.thumbImage} />
                        <View style={styles.newBadge}>
                          <Text style={styles.newBadgeText}>NEW</Text>
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.thumbRemoveBtn}
                        onPress={() => handleRemovePendingAttachment(att.id)}
                        disabled={saving}
                      >
                        <Ionicons name="close" size={12} color={Theme.colors.white} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.attEmptyText}>
                  Attach bill, slip, or screenshot (up to {MAX_ATTACHMENTS} photos)
                </Text>
              )}
            </View>
          </ScrollView>

          {/* Action Row */}
          <View style={styles.actionRow}>
            {isEdit && canDelete && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={handleDelete}
                disabled={deleting || saving}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color={Theme.colors.danger} />
                ) : (
                  <Ionicons name="trash-outline" size={20} color={Theme.colors.danger} />
                )}
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                styles.saveBtn,
                { backgroundColor: accentColor },
                (saving || deleting) && styles.btnDisabled,
              ]}
              onPress={handleSave}
              disabled={saving || deleting}
            >
              {saving ? (
                <ActivityIndicator color={Theme.colors.white} />
              ) : (
                <Text style={styles.saveBtnText}>
                  {isEdit
                    ? 'Update Entry'
                    : isTransfer
                    ? 'Save Transfer'
                    : isIn
                    ? 'Save IN Entry'
                    : 'Save OUT Entry'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Full-Screen Attachment Image Preview */}
      <Modal
        visible={Boolean(previewUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewUri(null)}
      >
        <View style={styles.previewModalOverlay}>
          <TouchableOpacity
            style={styles.previewModalClose}
            onPress={() => setPreviewUri(null)}
          >
            <Ionicons name="close" size={26} color={Theme.colors.white} />
          </TouchableOpacity>
          {previewUri && (
            <Image
              source={{ uri: previewUri }}
              style={styles.previewFullImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    backgroundColor: Theme.colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: Theme.spacing.lg,
    paddingTop: Theme.spacing.sm,
    paddingBottom: Platform.OS === 'ios' ? 34 : Theme.spacing.lg,
    maxHeight: '90%',
  },
  sheetScroll: {
    flexGrow: 0,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Theme.colors.border,
    alignSelf: 'center',
    marginBottom: Theme.spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Theme.spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  directionBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Theme.radii.round,
  },
  directionBadgeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  voucherMeta: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    fontWeight: '500',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Theme.colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  transferFlowBox: {
    flexDirection: 'row',
    backgroundColor: Theme.colors.background,
    borderRadius: Theme.radii.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    padding: 3,
    gap: 4,
    marginBottom: 6,
  },
  flowTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: Theme.radii.sm,
  },
  flowTabActive: {
    backgroundColor: Theme.colors.primary,
  },
  flowTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.textSecondary,
    flexShrink: 1,
  },
  flowTabTextActive: {
    color: Theme.colors.white,
  },
  transferHint: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Theme.colors.background,
    borderWidth: 2,
    borderRadius: Theme.radii.lg,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 10,
  },
  currencyPrefix: {
    fontSize: 22,
    fontWeight: '700',
    color: Theme.colors.textSecondary,
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    fontSize: 32,
    fontWeight: '700',
    color: Theme.colors.text,
    paddingVertical: 2,
  },
  previewCard: {
    marginBottom: Theme.spacing.sm,
    paddingHorizontal: 2,
    gap: 4,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  previewRowDivider: {
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Theme.colors.border,
  },
  previewLabel: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    flex: 1,
  },
  previewValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: Theme.spacing.sm,
  },
  selectorPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Theme.colors.background,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  datePill: {
    flex: 0.72,
  },
  selectorPillText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  pickerContainer: {
    backgroundColor: Theme.colors.background,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.md,
    marginBottom: Theme.spacing.sm,
    maxHeight: 150,
    overflow: 'hidden',
  },
  pickerScroll: {
    paddingVertical: 4,
  },
  partyPickerContainer: {
    backgroundColor: Theme.colors.background,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.md,
    marginBottom: Theme.spacing.sm,
    overflow: 'hidden',
  },
  partySearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
    backgroundColor: Theme.colors.white,
  },
  partySearchInput: {
    flex: 1,
    fontSize: 13,
    color: Theme.colors.text,
    paddingVertical: 0,
  },
  partyPickerScroll: {
    maxHeight: 170,
  },
  partyPickerInfo: {
    flex: 1,
    marginRight: 8,
  },
  partyPickerMeta: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 1,
  },
  emptyPickerText: {
    fontSize: 13,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    paddingVertical: 14,
  },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pickerItemSelected: {
    backgroundColor: Theme.colors.primary + '12',
  },
  pickerItemText: {
    fontSize: 14,
    color: Theme.colors.text,
  },
  pickerItemTextSelected: {
    fontWeight: '700',
    color: Theme.colors.primary,
  },
  noteInput: {
    backgroundColor: Theme.colors.background,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: Theme.colors.text,
    marginBottom: Theme.spacing.sm,
  },
  attachmentsBox: {
    backgroundColor: Theme.colors.background,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.radii.md,
    padding: 10,
    marginBottom: Theme.spacing.md,
  },
  attachmentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  attachmentsTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  attachmentsLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.colors.text,
  },
  attachBtnRow: {
    flexDirection: 'row',
    gap: 6,
  },
  attachActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Theme.radii.round,
    backgroundColor: Theme.colors.primary + '14',
  },
  attachActionText: {
    fontSize: 11,
    fontWeight: '700',
    color: Theme.colors.primary,
  },
  attLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  attLoadingText: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
  },
  attEmptyText: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
  },
  thumbRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  thumbCard: {
    width: 68,
    height: 68,
    position: 'relative',
  },
  thumbTouchable: {
    width: 68,
    height: 68,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: Theme.colors.white,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  thumbPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  newBadge: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingVertical: 1,
    alignItems: 'center',
  },
  newBadgeText: {
    color: Theme.colors.white,
    fontSize: 9,
    fontWeight: '700',
  },
  thumbRemoveBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Theme.colors.danger,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Theme.colors.white,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 6,
  },
  deleteBtn: {
    width: 50,
    height: 50,
    borderRadius: Theme.radii.lg,
    backgroundColor: Theme.colors.danger + '15',
    borderWidth: 1,
    borderColor: Theme.colors.danger + '40',
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtn: {
    flex: 1,
    height: 50,
    borderRadius: Theme.radii.lg,
    justifyContent: 'center',
    alignItems: 'center',
    ...Theme.shadows.sm,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  saveBtnText: {
    color: Theme.colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  previewModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  previewModalClose: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 54 : 24,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  previewFullImage: {
    width: '100%',
    height: '80%',
  },
});
