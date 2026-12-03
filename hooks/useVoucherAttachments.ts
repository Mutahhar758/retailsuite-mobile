import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import {
  type AttachableVoucherType,
  type VoucherAttachmentDto,
  voucherAttachmentService,
} from '../services/voucherAttachmentService';

export interface MobileVoucherAttachmentItem {
  id: string;
  attachmentId?: number;
  mediaId?: string;
  uri: string;
  fileName: string;
  mimeType?: string;
  downloadUrl?: string | null;
  isLocal: boolean;
}

const mapDtoToItem = (dto: VoucherAttachmentDto): MobileVoucherAttachmentItem => ({
  id: `saved-${dto.id}`,
  attachmentId: dto.id,
  mediaId: dto.mediaId,
  uri: dto.fileUrl || dto.downloadUrl || '',
  fileName: dto.fileName || 'Attachment',
  downloadUrl: dto.downloadUrl || dto.fileUrl,
  isLocal: false,
});

export function useVoucherAttachments(
  vType: AttachableVoucherType,
  voucherNo?: string,
  isEdit?: boolean
) {
  const [attachments, setAttachments] = useState<MobileVoucherAttachmentItem[]>([]);
  const [attachmentsLoading, setAttachmentsLoading] = useState(false);
  const removedSavedIdsRef = useRef<number[]>([]);

  const loadAttachments = useCallback(
    async (targetVoucherNo: string) => {
      try {
        setAttachmentsLoading(true);
        const list = await voucherAttachmentService.getAttachments(vType, targetVoucherNo);
        setAttachments((list || []).map(mapDtoToItem));
        removedSavedIdsRef.current = [];
      } catch (err) {
        console.error(`Failed to load ${vType} attachments`, err);
      } finally {
        setAttachmentsLoading(false);
      }
    },
    [vType]
  );

  useEffect(() => {
    if (isEdit && voucherNo && voucherNo !== 'new') {
      loadAttachments(voucherNo);
    } else {
      setAttachments([]);
      removedSavedIdsRef.current = [];
    }
  }, [isEdit, voucherNo, loadAttachments]);

  const handleRemoveSaved = useCallback((attachmentId: number) => {
    if (!removedSavedIdsRef.current.includes(attachmentId)) {
      removedSavedIdsRef.current.push(attachmentId);
    }
  }, []);

  const resetAttachments = useCallback(() => {
    setAttachments([]);
    removedSavedIdsRef.current = [];
  }, []);

  const syncAttachments = useCallback(
    async (targetVoucherNo: string, reloadAfter = false) => {
      const idsToDelete = [...removedSavedIdsRef.current];
      const localItems = attachments.filter((item) => item.isLocal && item.uri);

      if (idsToDelete.length === 0 && localItems.length === 0) {
        return;
      }

      setAttachmentsLoading(true);
      const failures: string[] = [];

      try {
        for (const attachmentId of idsToDelete) {
          try {
            await voucherAttachmentService.deleteAttachment(vType, targetVoucherNo, attachmentId);
          } catch (err) {
            failures.push(`delete #${attachmentId}`);
            console.error('Failed to delete attachment', err);
          }
        }
        removedSavedIdsRef.current = [];

        for (const item of localItems) {
          try {
            await voucherAttachmentService.uploadAndAttach(vType, targetVoucherNo, {
              uri: item.uri,
              fileName: item.fileName,
              mimeType: item.mimeType,
              description: item.fileName,
            });
          } catch (err) {
            failures.push(item.fileName);
            console.error(`Failed to upload attachment "${item.fileName}"`, err);
          }
        }

        if (failures.length > 0) {
          Alert.alert(
            'Partial Attachment Sync',
            `Voucher was saved, but some attachment changes failed (${failures.join(', ')}).`
          );
        }

        if (reloadAfter) {
          await loadAttachments(targetVoucherNo);
        }
      } finally {
        setAttachmentsLoading(false);
      }
    },
    [attachments, vType, loadAttachments]
  );

  return {
    attachments,
    setAttachments,
    attachmentsLoading,
    handleRemoveSaved,
    syncAttachments,
    resetAttachments,
  };
}
