import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ReturnVoucherForm } from '../../components/returns/ReturnVoucherForm';

export default function PurchaseReturnDetailScreen() {
  const { voucherNo } = useLocalSearchParams<{ voucherNo: string }>();
  return <ReturnVoucherForm kind="purchase" voucherNo={voucherNo} />;
}
