/**
 * Utility functions for numeric calculations and consistent currency formatting.
 */

/**
 * Rounds a number to a specified number of decimal places cleanly.
 */
export const round = (value: number, decimals: number = 2): number => {
  if (value === null || value === undefined || isNaN(value)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

/**
 * Formats a numeric value as Pakistani Rupees consistently (e.g. "Rs. 12,450").
 */
export const formatCurrency = (
  value: number | null | undefined,
  options?: {
    decimals?: number;
    prefix?: string;
    showSign?: boolean;
  }
): string => {
  const num = Number(value ?? 0);
  const safe = isNaN(num) ? 0 : num;
  const decimals = options?.decimals ?? 0;
  const prefix = options?.prefix ?? 'Rs.';
  const abs = Math.abs(safe);

  const formatted = abs.toLocaleString('en-PK', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const sign = safe < 0 ? '-' : options?.showSign && safe > 0 ? '+' : '';
  return prefix ? `${sign}${prefix} ${formatted}` : `${sign}${formatted}`;
};

/**
 * Formats large numbers compactly for charts and summary cards (e.g. "Rs. 1.2M", "Rs. 45k").
 */
export const formatCompactCurrency = (
  value: number | null | undefined,
  withPrefix: boolean = false
): string => {
  const num = Number(value ?? 0);
  const safe = isNaN(num) ? 0 : num;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  const prefix = withPrefix ? 'Rs. ' : '';

  if (abs >= 1_000_000) return `${sign}${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${prefix}${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${sign}${prefix}${Math.round(abs)}`;
};

/**
 * Formats a plain number with locale grouping.
 */
export const formatNumber = (value: number | null | undefined, maxDecimals: number = 2): string => {
  const num = Number(value ?? 0);
  if (isNaN(num)) return '0';
  return num.toLocaleString('en-PK', { maximumFractionDigits: maxDecimals });
};
