import { Stack } from 'expo-router';
import { Theme } from '../../constants/theme';

export default function SaleReturnsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: Theme.colors.surface },
        headerTintColor: Theme.colors.text,
        headerTitleStyle: { fontSize: 17, fontWeight: '700' },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Sale Returns' }} />
      <Stack.Screen name="[voucherNo]" options={{ title: 'Sale Return' }} />
    </Stack>
  );
}
