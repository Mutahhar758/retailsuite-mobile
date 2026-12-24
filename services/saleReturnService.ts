import api from './api';

export interface SaleReturn {
  date: string;
  voucherNo: string;
  account: string;
  amount?: number;
  createdBy: string;
  createdOn: string;
  lastModifiedBy?: string;
  lastModifiedOn?: string;
}

export interface SaleReturnLine {
  seq: number;
  date: string;
  voucherNo: string;
  accountId: string;
  narration?: string;
  narrationId?: string;
  description?: string;
  itemId: string;
  unit?: string | null;
  qty: number;
  rate: number;
  discount: number;
  amount: number;
  imei?: string;
  imei2?: string;
  secQty?: number;
  secRate?: number;
  secUnit?: string | null;
  createdBy: string;
  createdOn: string;
}

export interface SaleReturnLineRequest {
  seq: number;
  itemId: string;
  unit: string | null;
  qty: number;
  rate: number;
  discount: number;
  imei?: string;
  imei2?: string;
  secQty?: number;
  secRate?: number;
  secUnit?: string | null;
}

export interface SaleReturnCreateRequest {
  date: string;
  account: string;
  narration?: string;
  description?: string;
  lines: SaleReturnLineRequest[];
}

export interface SaleReturnListParams {
  fromDate?: string;
  toDate?: string;
  account?: string;
  voucherNo?: string;
  pageNumber?: number;
  pageSize?: number;
}

export interface PaginatedSaleReturns {
  data: SaleReturn[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
}

export const saleReturnService = {
  async getList(params?: SaleReturnListParams): Promise<PaginatedSaleReturns> {
    const response = await api.get('/api/SaleReturns/paged', { params });
    const body = response.data?.body;
    const totalCount = body?.metadata?.totalCount ?? 0;
    const pageSize = body?.metadata?.pageSize ?? params?.pageSize ?? 20;
    return {
      data: (body?.data ?? []) as SaleReturn[],
      totalCount,
      currentPage: body?.metadata?.currentPage ?? 1,
      totalPages: body?.metadata?.totalPages ?? Math.max(1, Math.ceil(totalCount / pageSize)),
    };
  },

  async getDetail(voucherNo: string): Promise<SaleReturnLine[]> {
    const response = await api.get(`/api/SaleReturns/${voucherNo}`);
    return (response.data?.body ?? []) as SaleReturnLine[];
  },

  async create(request: SaleReturnCreateRequest): Promise<string> {
    const response = await api.post('/api/SaleReturns', request);
    return response.data?.body as string;
  },

  async update(voucherNo: string, request: SaleReturnCreateRequest): Promise<void> {
    await api.put(`/api/SaleReturns/${voucherNo}`, request);
  },

  async delete(voucherNo: string): Promise<void> {
    await api.delete(`/api/SaleReturns/${voucherNo}`);
  },
};
