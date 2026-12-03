import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import { Theme } from '../constants/theme';
import type { MobileVoucherAttachmentItem } from '../hooks/useVoucherAttachments';

interface VoucherAttachmentsSectionProps {
  value: MobileVoucherAttachmentItem[];
  onChange: (items: MobileVoucherAttachmentItem[]) => void;
  onRemoveSaved?: (attachmentId: number) => void;
  maxFiles?: number;
  disabled?: boolean;
  loading?: boolean;
  title?: string;
}

const getExtension = (fileName: string): string => {
  const clean = (fileName || '').trim();
  const idx = clean.lastIndexOf('.');
  if (idx <= 0 || idx === clean.length - 1) return '';
  return clean.slice(idx + 1).toLowerCase();
};

const isImageFile = (item: MobileVoucherAttachmentItem): boolean => {
  if (item.mimeType?.startsWith('image/')) return true;
  const ext = getExtension(item.fileName);
  return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'bmp'].includes(ext);
};

export const VoucherAttachmentsSection: React.FC<VoucherAttachmentsSectionProps> = ({
  value,
  onChange,
  onRemoveSaved,
  maxFiles = 2,
  disabled = false,
  loading = false,
  title = 'Attachments',
}) => {
  const [previewItem, setPreviewItem] = useState<MobileVoucherAttachmentItem | null>(null);

  const remaining = Math.max(0, maxFiles - value.length);
  const isFull = remaining === 0;
  const isDisabled = disabled || loading;

  const handleTakePhoto = async () => {
    if (isDisabled) return;
    if (remaining <= 0) {
      Alert.alert('Limit Reached', `Maximum ${maxFiles} attachments are allowed per voucher.`);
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
      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        const fileName = asset.fileName || `photo_${Date.now()}.jpg`;
        onChange([
          ...value,
          {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            uri: asset.uri,
            fileName,
            mimeType: asset.mimeType || 'image/jpeg',
            isLocal: true,
          },
        ]);
      }
    } catch {
      Alert.alert('Camera Error', 'Could not capture image.');
    }
  };

  const handlePickFromGallery = async () => {
    if (isDisabled) return;
    if (remaining <= 0) {
      Alert.alert('Limit Reached', `Maximum ${maxFiles} attachments are allowed per voucher.`);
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
        allowsMultipleSelection: remaining > 1,
        selectionLimit: remaining,
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.length) {
        const picked = result.assets.slice(0, remaining).map((asset, idx) => ({
          id: `local-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          uri: asset.uri,
          fileName: asset.fileName || `image_${Date.now()}_${idx}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
          isLocal: true,
        }));
        onChange([...value, ...picked]);
      }
    } catch {
      Alert.alert('Gallery Error', 'Could not pick image.');
    }
  };

  const promptAddChoice = () => {
    if (isDisabled || isFull) return;
    Alert.alert('Add Attachment', 'Choose how you want to attach a file:', [
      { text: 'Camera', onPress: handleTakePhoto },
      { text: 'Photo Gallery', onPress: handlePickFromGallery },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleRemove = (item: MobileVoucherAttachmentItem) => {
    if (isDisabled) return;
    if (!item.isLocal && item.attachmentId !== undefined) {
      onRemoveSaved?.(item.attachmentId);
    }
    onChange(value.filter((entry) => entry.id !== item.id));
  };

  const handleOpenItem = async (item: MobileVoucherAttachmentItem) => {
    if (isImageFile(item) && item.uri) {
      setPreviewItem(item);
      return;
    }
    const url = item.downloadUrl || item.uri;
    if (url && url.startsWith('http')) {
      try {
        await WebBrowser.openBrowserAsync(url);
      } catch {
        Alert.alert('Unable to Open', 'Could not open this document.');
      }
    } else {
      Alert.alert(item.fileName, 'Document preview is available after saving.');
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerIcon}>
            <Ionicons name="attach" size={16} color={Theme.colors.primary} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.optional}>(Optional)</Text>
          {loading && <ActivityIndicator size="small" color={Theme.colors.primary} style={{ marginLeft: 4 }} />}
        </View>

        <View
          style={[
            styles.counterPill,
            value.length > 0 && !isFull && styles.counterPartial,
            isFull && styles.counterFull,
          ]}
        >
          <View
            style={[
              styles.counterDot,
              value.length > 0 && !isFull && { backgroundColor: Theme.colors.primary },
              isFull && { backgroundColor: Theme.colors.success },
            ]}
          />
          <Text
            style={[
              styles.counterText,
              value.length > 0 && !isFull && { color: Theme.colors.primary },
              isFull && { color: '#2F855A' },
            ]}
          >
            {value.length} / {maxFiles}
          </Text>
        </View>
      </View>

      {/* Body */}
      {value.length === 0 ? (
        <View style={styles.emptyDropper}>
          <View style={styles.dropperIconBadge}>
            <Ionicons name="cloud-upload-outline" size={24} color={Theme.colors.primary} />
          </View>
          <Text style={styles.dropperPrimary}>Attach receipt, invoice, or slip</Text>
          <Text style={styles.dropperSecondary}>Up to {maxFiles} images or documents per voucher</Text>

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.actionBtn, isDisabled && styles.disabledBtn]}
              onPress={handleTakePhoto}
              disabled={isDisabled}
              activeOpacity={0.75}
            >
              <Ionicons name="camera-outline" size={16} color={Theme.colors.primary} />
              <Text style={styles.actionBtnText}>Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, styles.actionBtnPrimary, isDisabled && styles.disabledBtn]}
              onPress={handlePickFromGallery}
              disabled={isDisabled}
              activeOpacity={0.75}
            >
              <Ionicons name="images-outline" size={16} color="#FFFFFF" />
              <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>Gallery</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.slotsRow}>
          {value.map((item) => {
            const isImg = isImageFile(item);
            const ext = (getExtension(item.fileName) || 'FILE').toUpperCase();

            return (
              <View key={item.id} style={styles.fileCard}>
                <TouchableOpacity
                  style={styles.thumbWrap}
                  onPress={() => handleOpenItem(item)}
                  activeOpacity={0.8}
                >
                  {isImg && item.uri ? (
                    <Image source={{ uri: item.uri }} style={styles.thumbImg} resizeMode="cover" />
                  ) : (
                    <View style={styles.docTile}>
                      <Ionicons
                        name={ext === 'PDF' ? 'document-text-outline' : 'document-outline'}
                        size={26}
                        color={ext === 'PDF' ? '#DC2626' : Theme.colors.primary}
                      />
                      <Text style={styles.docExt}>{ext}</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <View style={styles.cardFooter}>
                  <Text style={styles.fileName} numberOfLines={1} ellipsizeMode="middle">
                    {item.fileName}
                  </Text>
                  <View style={styles.cardMetaRow}>
                    <View
                      style={[
                        styles.statusBadge,
                        item.isLocal ? styles.statusPending : styles.statusSaved,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          { color: item.isLocal ? Theme.colors.primary : '#2F855A' },
                        ]}
                      >
                        {item.isLocal ? 'Pending' : 'Saved'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleRemove(item)}
                      disabled={isDisabled}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={styles.removeBtn}
                    >
                      <Ionicons name="trash-outline" size={15} color={Theme.colors.danger} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })}

          {!isFull && (
            <TouchableOpacity
              style={[styles.addSlotCard, isDisabled && styles.disabledBtn]}
              onPress={promptAddChoice}
              disabled={isDisabled}
              activeOpacity={0.75}
            >
              <View style={styles.addSlotPlus}>
                <Ionicons name="add" size={22} color={Theme.colors.primary} />
              </View>
              <Text style={styles.addSlotTitle}>Add file {value.length + 1} of {maxFiles}</Text>
              <Text style={styles.addSlotSub}>Camera or Gallery</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Full-Screen Image Preview Modal */}
      <Modal
        visible={!!previewItem}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {previewItem?.fileName}
            </Text>
            <TouchableOpacity
              onPress={() => setPreviewItem(null)}
              style={styles.modalCloseBtn}
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          {previewItem?.uri ? (
            <Image
              source={{ uri: previewItem.uri }}
              style={styles.modalImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
    marginBottom: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: 'rgba(108, 99, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  optional: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
  },
  counterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  counterPartial: {
    backgroundColor: 'rgba(108, 99, 255, 0.08)',
    borderColor: 'rgba(108, 99, 255, 0.35)',
  },
  counterFull: {
    backgroundColor: 'rgba(72, 187, 120, 0.12)',
    borderColor: 'rgba(72, 187, 120, 0.4)',
  },
  counterDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
  },
  counterText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Theme.colors.textSecondary,
  },
  emptyDropper: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  dropperIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(108, 99, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  dropperPrimary: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  dropperSecondary: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    marginTop: 2,
    marginBottom: 14,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(108, 99, 255, 0.35)',
    backgroundColor: 'rgba(108, 99, 255, 0.06)',
  },
  actionBtnPrimary: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.colors.primary,
  },
  disabledBtn: {
    opacity: 0.55,
  },
  slotsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  fileCard: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  thumbWrap: {
    height: 92,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  docTile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  docExt: {
    fontSize: 11,
    fontWeight: '700',
    color: Theme.colors.textSecondary,
  },
  cardFooter: {
    padding: 8,
    gap: 6,
  },
  fileName: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.colors.text,
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  statusSaved: {
    backgroundColor: 'rgba(72, 187, 120, 0.14)',
  },
  statusPending: {
    backgroundColor: 'rgba(108, 99, 255, 0.12)',
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  removeBtn: {
    padding: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(245, 101, 101, 0.1)',
  },
  addSlotCard: {
    flex: 1,
    minHeight: 146,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    gap: 4,
  },
  addSlotPlus: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(108, 99, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  addSlotTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: Theme.colors.text,
    textAlign: 'center',
  },
  addSlotSub: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    padding: 16,
  },
  modalHeader: {
    position: 'absolute',
    top: 48,
    left: 16,
    right: 16,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalImage: {
    width: '100%',
    height: '75%',
  },
});

export default VoucherAttachmentsSection;
