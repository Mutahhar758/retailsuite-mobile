const radii = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  round: 9999,
} as const;

export const Theme = {
  colors: {
    // Primary Brand — Modern Fintech Indigo
    primary: '#4F46E5',
    primaryDark: '#3730A3',
    primaryLight: '#818CF8',
    primarySoft: '#EEF2FF',
    primaryBorder: '#C7D2FE',

    // Secondary Accent
    secondary: '#0EA5E9',
    secondarySoft: '#E0F2FE',

    // Neutral Canvas & Surfaces (Slate Scale)
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceMuted: '#F1F5F9',
    surfaceSubtle: '#F8FAFC',

    // Ink / Typography
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#94A3B8',

    // Borders
    border: '#E2E8F0',
    borderSubtle: '#F1F5F9',
    borderStrong: '#CBD5E1',

    // Semantic Status
    success: '#16A34A',
    successDark: '#15803D',
    successSoft: '#DCFCE7',

    danger: '#DC2626',
    dangerDark: '#B91C1C',
    dangerSoft: '#FEE2E2',

    warning: '#D97706',
    warningDark: '#B45309',
    warningSoft: '#FEF3C7',

    info: '#2563EB',
    infoSoft: '#DBEAFE',

    purple: '#7C3AED',
    purpleSoft: '#F5F3FF',

    // Base & Overlays
    white: '#FFFFFF',
    black: '#000000',
    glass: 'rgba(255, 255, 255, 0.85)',
    glassDark: 'rgba(15, 23, 42, 0.65)',
  },
  spacing: {
    xxs: 2,
    xs: 4,
    sm: 8,
    smd: 12,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
  },
  radii,
  // Kept as alias for backward compatibility across existing screens
  borderRadius: radii,
  layout: {
    headerHeight: 56,
    searchBarHeight: 44,
    fabSize: 56,
    minTouchTarget: 44,
  },
  typography: {
    h1: { fontSize: 28, fontWeight: '700' as const, letterSpacing: -0.4 },
    h2: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3 },
    h3: { fontSize: 18, fontWeight: '600' as const, letterSpacing: -0.2 },
    subtitle: { fontSize: 16, fontWeight: '600' as const },
    body: { fontSize: 15, fontWeight: '400' as const },
    bodyMedium: { fontSize: 15, fontWeight: '500' as const },
    caption: { fontSize: 13, fontWeight: '400' as const },
    small: { fontSize: 12, fontWeight: '500' as const },
    sizes: {
      h1: 28,
      h2: 22,
      h3: 18,
      body: 15,
      bodyMedium: 15,
      caption: 13,
      small: 12,
    },
  },
  shadows: {
    xs: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 2,
      elevation: 1,
    },
    sm: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 4,
      elevation: 2,
    },
    md: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      elevation: 4,
    },
    lg: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.12,
      shadowRadius: 18,
      elevation: 8,
    },
  },
};
