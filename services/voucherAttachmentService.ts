import axios from 'axios';
import { Platform } from 'react-native';
import api from './api';

export type AttachableVoucherType = 'SL' | 'PU' | 'RV' | 'PV' | 'JV';

export interface VoucherAttachmentDto {
  id: number;
  vType: string;
  vNo: string;
  mediaId: string;
  fileName: string;
  fileUrl?: string | null;
  downloadUrl?: string | null;
  description?: string | null;
  createdOn: string;
  createdBy?: string | null;
}

const ENDPOINT_PREFIX: Record<AttachableVoucherType, string> = {
  SL: '/api/sales',
  PU: '/api/purchases',
  RV: '/api/receipts',
  PV: '/api/payments',
  JV: '/api/journalvouchers',
};

function sanitizeFileName(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || `attachment_${Date.now()}.jpg`;
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.includes('.') ? cleaned : `${cleaned}.jpg`;
}

function guessMimeType(fileName: string, providedType?: string): string {
  if (providedType && providedType.includes('/')) return providedType;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'image/jpeg';
}

export const voucherAttachmentService = {
  async getUploadUrl(vType: AttachableVoucherType, fileName: string) {
    const prefix = ENDPOINT_PREFIX[vType];
    const cleanName = sanitizeFileName(fileName);
    const response = await api.post(`${prefix}/attachments/presigned-upload-url`, null, {
      params: { fileName: cleanName },
    });
    const data = response?.data?.body;
    if (!data?.uploadUrl || !data?.fileId) {
      throw new Error(
        response?.data?.metadata?.message ||
          'Server did not return a valid upload URL for the attachment.'
      );
    }
    return data as { fileId: string; uploadUrl: string; expiresAt?: string };
  },

  async uploadFile(
    vType: AttachableVoucherType,
    uri: string,
    fileName: string,
    mimeType?: string
  ): Promise<{ mediaId: string; fileName: string }> {
    const cleanName = sanitizeFileName(fileName);
    const { fileId, uploadUrl } = await this.getUploadUrl(vType, cleanName);
    const formData = new FormData();
    formData.append('File', {
      uri: Platform.OS === 'ios' ? uri.replace('file://', '') : uri,
      name: cleanName,
      type: guessMimeType(cleanName, mimeType),
    } as any);

    await axios.post(uploadUrl, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return { mediaId: fileId, fileName: cleanName };
  },

  async getAttachments(
    vType: AttachableVoucherType,
    voucherNo: string
  ): Promise<VoucherAttachmentDto[]> {
    const prefix = ENDPOINT_PREFIX[vType];
    const response = await api.get(`${prefix}/${encodeURIComponent(voucherNo)}/attachments`);
    return (response.data?.body ?? []) as VoucherAttachmentDto[];
  },

  async addAttachment(
    vType: AttachableVoucherType,
    voucherNo: string,
    request: { mediaId: string; fileName?: string; description?: string }
  ): Promise<VoucherAttachmentDto> {
    const prefix = ENDPOINT_PREFIX[vType];
    const response = await api.post(
      `${prefix}/${encodeURIComponent(voucherNo)}/attachments`,
      request
    );
    return response.data?.body as VoucherAttachmentDto;
  },

  async uploadAndAttach(
    vType: AttachableVoucherType,
    voucherNo: string,
    file: { uri: string; fileName: string; mimeType?: string; description?: string }
  ): Promise<VoucherAttachmentDto> {
    const uploaded = await this.uploadFile(vType, file.uri, file.fileName, file.mimeType);
    return await this.addAttachment(vType, voucherNo, {
      mediaId: uploaded.mediaId,
      fileName: uploaded.fileName,
      description: file.description,
    });
  },

  async deleteAttachment(
    vType: AttachableVoucherType,
    voucherNo: string,
    attachmentId: number
  ): Promise<void> {
    const prefix = ENDPOINT_PREFIX[vType];
    await api.delete(
      `${prefix}/${encodeURIComponent(voucherNo)}/attachments/${attachmentId}`
    );
  },
};
