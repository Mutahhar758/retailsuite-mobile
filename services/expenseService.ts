import { chartOfAccountService, ChartOfAccountHeadDto } from './chartOfAccountService';
import { paymentService, PaymentCreateRequest } from './paymentService';
import { COA_LEVELS, COA_PREFIXES } from '../constants/chartOfAccountConstants';

export interface RecordExpenseRequest {
  date: string;
  expenseAccountId: string;
  cashBankAccountId: string;
  amount: number;
  remarks?: string;
  payee?: string;
}

export const OPERATING_EXPENSES_PREFIX = COA_PREFIXES.OPERATING_EXPENSES;
export const DEFAULT_ADMIN_EXPENSES_PREFIX = COA_PREFIXES.DEFAULT_ADMIN_EXPENSES;

export const expenseService = {
  async getSubcategories(): Promise<ChartOfAccountHeadDto[]> {
    return await chartOfAccountService.getLookup(OPERATING_EXPENSES_PREFIX, COA_LEVELS.CATEGORY);
  },

  async getExpenseItems(subcategoryId?: string): Promise<ChartOfAccountHeadDto[]> {
    const prefix = subcategoryId || OPERATING_EXPENSES_PREFIX;
    return await chartOfAccountService.getLookup(prefix, COA_LEVELS.DETAIL);
  },

  async createExpenseItem(title: string, parentSubcategoryId: string): Promise<string> {
    return await chartOfAccountService.create({
      title: title.trim(),
      parentId: parentSubcategoryId,
    });
  },

  async recordExpense(req: RecordExpenseRequest): Promise<string> {
    const paymentReq: PaymentCreateRequest = {
      date: req.date,
      cashBankAccount: req.cashBankAccountId,
      narration: req.payee ? `Paid to: ${req.payee}` : undefined,
      lines: [
        {
          seq: 1,
          account: req.expenseAccountId,
          amount: req.amount,
          remarks: req.remarks || (req.payee ? `Paid to ${req.payee}` : undefined),
        },
      ],
    };

    return await paymentService.create(paymentReq);
  },

  async getList(params?: {
    fromDate?: string;
    toDate?: string;
    pageNumber?: number;
    pageSize?: number;
  }) {
    return await paymentService.getList({
      fromDate: params?.fromDate,
      toDate: params?.toDate,
      pageNumber: params?.pageNumber || 1,
      pageSize: params?.pageSize || 20,
    });
  },
};
