/**
 * Resolves formatted voucher numbers (e.g. "SL-101", "PU-25", "PV-12") or backend PDF
 * web URLs (e.g. "https://.../daily-entries/sale/101") to Expo Router mobile routes.
 */
export function getMobileVoucherRoute(
  rawVoucherNo?: string | null,
  fallbackPrefix?: string
): string | null {
  if (!rawVoucherNo) return null;

  const trimmed = String(rawVoucherNo).trim();
  if (!trimmed || trimmed === '-') return null;

  let prefix = '';
  let cleanNo = trimmed;

  const dashIdx = trimmed.indexOf('-');
  if (dashIdx > 0) {
    prefix = trimmed.substring(0, dashIdx).toUpperCase();
    cleanNo = trimmed.substring(dashIdx + 1).trim();
  } else {
    const match = trimmed.match(/^([A-Za-z]+)(\d.*)$/);
    if (match) {
      prefix = match[1].toUpperCase();
      cleanNo = match[2].trim();
    } else if (fallbackPrefix) {
      prefix = fallbackPrefix.toUpperCase();
      cleanNo = trimmed;
    }
  }

  if (!cleanNo) return null;
  const encoded = encodeURIComponent(cleanNo);

  switch (prefix) {
    case 'PV':
    case 'CPV':
    case 'BPV':
      return `/payments/${encoded}`;
    case 'RV':
    case 'CRV':
    case 'BRV':
      return `/receipts/${encoded}`;
    case 'SL':
    case 'SI':
      return `/sales/${encoded}`;
    case 'PU':
    case 'PI':
      return `/purchases/${encoded}`;
    case 'SR':
      return `/sale-returns/${encoded}`;
    case 'PR':
      return `/purchase-returns/${encoded}`;
    case 'SS':
    case 'SP':
      return `/sale-supplies/${encoded}`;
    default:
      return null;
  }
}

export function resolveMobileVoucherRouteFromUrl(url?: string | null): string | null {
  if (!url) return null;

  // Match /daily-entries/<segment>/<voucherNo> (both absolute URLs and relative paths)
  const match = url.match(/\/daily-entries\/([a-z-]+)\/([^/?#]+)/i);
  if (match) {
    const segment = match[1].toLowerCase();
    const voucherNo = decodeURIComponent(match[2]).trim();
    if (!voucherNo) return null;
    const encoded = encodeURIComponent(voucherNo);

    switch (segment) {
      case 'payment-voucher':
        return `/payments/${encoded}`;
      case 'receipt-voucher':
        return `/receipts/${encoded}`;
      case 'sale':
        return `/sales/${encoded}`;
      case 'purchase':
        return `/purchases/${encoded}`;
      case 'sale-return':
        return `/sale-returns/${encoded}`;
      case 'purchase-return':
        return `/purchase-returns/${encoded}`;
      case 'sale-supply':
        return `/sale-supplies/${encoded}`;
      default:
        return null;
    }
  }

  // Fallback: /voucher/open/<rawVoucherNo>
  const openMatch = url.match(/\/voucher\/open\/([^/?#]+)/i);
  if (openMatch) {
    return getMobileVoucherRoute(decodeURIComponent(openMatch[1]));
  }

  return null;
}
