import api from './api';

export interface PurchaseReturn {
  date: string;
  voucherNo: string;
  account: string;
  amount?: number;
  createdBy: string;
  createdOn: string;
  lastModifiedBy?: string;
  lastModifiedOn?: string;
}

export interface PurchaseReturnLine {
  seq: number;
  itemId: string;
  unit: string | null;
  qty: number;
  rate: number;
  addLess: number;
  amount: number;
  imei?: string;
  imei2?: string;
  secQty?: number;
  secRate?: number;
  secUnit?: string | null;
  itemTitle?: string;
  narration?: string;
  narrationId?: string;
  date?: string;
  accountId?: string;
  description?: string;
}

export interface PurchaseReturnCreateRequest {
  date: string;
  account: string;
  description?: string;
  narration?: string;
  lines: {
    seq: number;
    itemId: string;
    unit: string | null;
    qty: number;
    rate: number;
    addLess: number;
    imei?: string;
    imei2?: string;
    secQty?: number;
    secRate?: number;
    secUnit?: string | null;
  }[];
}

export interface PurchaseReturnListParams {
  fromDate?: string;
  toDate?: string;
  account?: string;
  voucherNo?: string;
  searchTerm?: string;
  pageNumber?: number;
  pageSize?: number;
}

export interface PaginatedPurchaseReturns {
  data: PurchaseReturn[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
}

export const purchaseReturnService = {
  async getList(params?: PurchaseReturnListParams): Promise<PaginatedPurchaseReturns> {
    const response = await api.get('/api/PurchaseReturns/paged', { params });
    const body = response.data?.body;
    const totalCount = body?.metadata?.totalCount ?? 0;
    const pageSize = body?.metadata?.pageSize ?? params?.pageSize ?? 20;
    return {
      data: (body?.data ?? []) as PurchaseReturn[],
      totalCount,
      currentPage: body?.metadata?.currentPage ?? 1,
      totalPages: body?.metadata?.totalPages ?? Math.max(1, Math.ceil(totalCount / pageSize)),
    };
  },

  async getDetail(voucherNo: string): Promise<PurchaseReturnLine[]> {
    const response = await api.get(`/api/PurchaseReturns/${voucherNo}`);
    return (response.data?.body ?? []) as PurchaseReturnLine[];
  },

  async create(data: PurchaseReturnCreateRequest): Promise<string> {
    const response = await api.post('/api/PurchaseReturns', data);
    return response.data?.body as string;
  },

  async update(voucherNo: string, data: PurchaseReturnCreateRequest): Promise<void> {
    await api.put(`/api/PurchaseReturns/${voucherNo}`, data);
  },

  async delete(voucherNo: string): Promise<void> {
    await api.delete(`/api/PurchaseReturns/${voucherNo}`);
  },
};
