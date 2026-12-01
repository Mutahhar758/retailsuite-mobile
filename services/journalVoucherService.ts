import api from './api';

export interface JournalVoucherLineDto {
  seq: number;
  date: string;
  voucherNo: string;
  drAccountId: string;
  crAccountId: string;
  amount: number;
  narration?: string;
  narrationId?: string;
  remarks?: string;
  createdBy: string;
  createdOn: string;
  lastModifiedBy?: string;
  lastModifiedOn?: string;
}

export interface JournalVoucherLineRequest {
  seq: number;
  drAccount: string;
  crAccount: string;
  amount: number;
  remarks?: string;
}

export interface JournalVoucherCreateRequest {
  date: string;
  narration?: string;
  lines: JournalVoucherLineRequest[];
}

export interface JournalVoucherUpdateRequest {
  date: string;
  narration?: string;
  lines: JournalVoucherLineRequest[];
}

export const journalVoucherService = {
  async getDetail(voucherNo: string, account?: string) {
    const response = await api.get(`/api/journalvouchers/${encodeURIComponent(voucherNo)}`, {
      params: account ? { account } : undefined,
    });
    return (response.data?.body ?? []) as JournalVoucherLineDto[];
  },

  async create(request: JournalVoucherCreateRequest) {
    const response = await api.post('/api/journalvouchers', request);
    return response.data?.body as string;
  },

  async update(voucherNo: string, request: JournalVoucherUpdateRequest) {
    await api.put(`/api/journalvouchers/${encodeURIComponent(voucherNo)}`, request);
  },

  async delete(voucherNo: string) {
    await api.delete(`/api/journalvouchers/${encodeURIComponent(voucherNo)}`);
  },

  async deleteLine(voucherNo: string, seq: number) {
    await api.delete(`/api/journalvouchers/${encodeURIComponent(voucherNo)}/lines/${seq}`);
  },
};
