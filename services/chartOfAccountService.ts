import api from './api';

export interface ChartOfAccountDto {
  account: string;
  title: string;
  accType: string;
}

export interface ChartOfAccountHeadDto {
  account: string;
  title: string;
  accountType?: string;
  customerCategoryId?: string;
  customerCategoryTitle?: string;
  parentCustomerAccountId?: string;
  parentCustomerTitle?: string;
  isSubAccount?: boolean;
}

export const chartOfAccountService = {
  async getActiveAccounts() {
    const response = await api.get('/api/chartofaccounts');
    return response.data.body as ChartOfAccountDto[];
  },

  async getCustomerAccounts() {
    const response = await api.get('/api/chartofaccounts/customers');
    return response.data.body as ChartOfAccountHeadDto[];
  },

  async getDetailAccounts() {
    const response = await api.get('/api/chartofaccounts/detail');
    return response.data.body as ChartOfAccountHeadDto[];
  },

  async getCashBankAccounts() {
    const response = await api.get('/api/chartofaccounts/cashbanks');
    return response.data.body as ChartOfAccountHeadDto[];
  },

  async getSupplierAccounts() {
    const response = await api.get('/api/chartofaccounts/suppliers');
    return response.data.body as ChartOfAccountHeadDto[];
  },

  async getHeads(level: number = 4) {
    const response = await api.get('/api/chartofaccounts/heads', { params: { level } });
    return response.data.body as ChartOfAccountHeadDto[];
  },

  async getLookup(prefix: string, level?: number) {
    const response = await api.get('/api/chartofaccounts/lookup', {
      params: { prefix, ...(level !== undefined ? { level } : {}) },
    });
    return (response.data.body || []) as ChartOfAccountHeadDto[];
  },

  async create(data: { title: string; parentId: string }) {
    const response = await api.post('/api/chartofaccounts', data);
    return response.data.body as string;
  },
};
