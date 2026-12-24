import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ReturnVoucherForm } from '../../components/returns/ReturnVoucherForm';

export default function SaleReturnDetailScreen() {
  const { voucherNo } = useLocalSearchParams<{ voucherNo: string }>();
  return <ReturnVoucherForm kind="sale" voucherNo={voucherNo} />;
}
