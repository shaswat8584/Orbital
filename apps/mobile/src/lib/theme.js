import { createContext, useContext, useMemo } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { normalizeThemeMode, resolveThemeScheme } from './themeMode.js';

export { normalizeThemeMode, resolveThemeScheme };

export const dark = {
  background: '#101113',
  surface: '#17181B',
  surfaceHover: '#222429',
  surfaceActive: '#2A2C32',
  border: '#2A2C32',
  textPrimary: '#EDEEF0',
  textSecondary: '#A0A3AB',
  textMuted: '#737782',
  accent: '#8B7CFF',
  accentHover: '#9A8DFF',
  onAccent: '#FFFFFF',
  success: '#3FB950',
  warning: '#F0883E',
  danger: '#F85149',
};

export const light = {
  background: '#F8F8FA',
  surface: '#FFFFFF',
  surfaceHover: '#F0F0F3',
  surfaceActive: '#E8E8EE',
  border: '#E4E4E9',
  textPrimary: '#222329',
  textSecondary: '#656772',
  textMuted: '#858792',
  accent: '#6D5CE7',
  accentHover: '#5E4ED4',
  onAccent: '#FFFFFF',
  success: '#2E9E6B',
  warning: '#D99B26',
  danger: '#E05252',
};

export const skyLight = {
  background: '#FFFFFF',
  surface: '#F5F8FC',
  surfaceHover: '#EBF1F8',
  surfaceActive: '#E1EAF4',
  border: '#E3E9F1',
  textPrimary: '#1C1C1E',
  textSecondary: '#475467',
  textMuted: '#5F6B7E',
  accent: '#1D6FB5',
  accentHover: '#155A95',
  accentFill: '#B8DFFF',
  onAccent: '#14202B',
  success: '#1F7F56',
  warning: '#96650B',
  danger: '#C93B3B',
  tints: {
    sky: '#DDEEFD',
    lavender: '#E6DDF1',
    mint: '#D5EDDA',
    cream: '#F7EED5',
    inner: '#FFFFFF',
  },
};

export const skyDark = {
  background: '#17191D',
  surface: '#1F2227',
  surfaceHover: '#282C33',
  surfaceActive: '#323740',
  border: '#2E333B',
  textPrimary: '#F2F4F7',
  textSecondary: '#B8BFCA',
  textMuted: '#98A1AF',
  accent: '#9CCEF7',
  accentHover: '#B8DFFF',
  accentFill: '#B8DFFF',
  onAccent: '#14202B',
  success: '#7BD3A6',
  warning: '#EBC574',
  danger: '#F58A8A',
  tints: {
    sky: '#223649',
    lavender: '#352E47',
    mint: '#223B31',
    cream: '#413923',
    inner: '#17191D',
  },
};

export const retro = {
  background: '#FCF3E6',
  surface: '#FFFAF1',
  surfaceHover: '#FBEBD8',
  surfaceActive: '#F8DCC2',
  border: '#DCC3AE',
  ink: '#3B2622',
  dot: '#EBD7C2',
  headerBg: '#A9D9BC',
  navBg: '#DCCFF3',
  textPrimary: '#33211D',
  textSecondary: '#5C463F',
  textMuted: '#75594F',
  accent: '#A8492A',
  accentHover: '#8C3A1F',
  accentFill: '#F6BE96',
  onAccent: '#33211D',
  success: '#2E6F4C',
  warning: '#8A5A0E',
  danger: '#B03A34',
  tints: {
    sky: '#A9CBEE',
    lavender: '#CDB8EA',
    mint: '#A9D9BC',
    cream: '#F6BE96',
    inner: '#FFFAF1',
  },
};

export const THEME_OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
  { value: 'sky-light', label: 'Sky light', swatches: ['#1E1E1E', '#DDEEFD', '#E6DDF1', '#D5EDDA', '#F7EED5'] },
  { value: 'sky-dark', label: 'Sky dark', swatches: ['#0D0E10', '#223649', '#352E47', '#223B31', '#413923'] },
  { value: 'retro', label: 'Retro', swatches: ['#3B2622', '#F6BE96', '#A9D9BC', '#A9CBEE', '#CDB8EA'] },
];

const PALETTES = {
  dark,
  light,
  'sky-light': skyLight,
  'sky-dark': skyDark,
  retro,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const radii = {
  sm: 4,
  md: 6,
  lg: 8,
  xl: 12,
};

export const minTouchTarget = 44;

export const monoFontFamily = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export const numericText = {
  fontFamily: monoFontFamily,
  fontVariant: ['tabular-nums'],
};

export const theme = dark;

const THEME_FONTS = {
  sky: {
    body: 'PlusJakartaSans_400Regular',
    medium: 'PlusJakartaSans_500Medium',
    semibold: 'PlusJakartaSans_600SemiBold',
    bold: 'PlusJakartaSans_700Bold',
    heading: 'PlusJakartaSans_700Bold',
  },
  retro: {
    body: 'Nunito_500Medium',
    medium: 'Nunito_500Medium',
    semibold: 'Nunito_600SemiBold',
    bold: 'Nunito_700Bold',
    heading: 'PixelifySans_600SemiBold',
  },
  default: {
    body: undefined,
    medium: undefined,
    semibold: undefined,
    bold: undefined,
    heading: undefined,
  },
};

const ThemeContext = createContext({
  colors: dark,
  mode: 'dark',
  resolvedScheme: 'dark',
  isSky: false,
  isRetro: false,
  fonts: THEME_FONTS.default,
});

export function ThemeProvider({ mode = 'dark', children }) {
  const systemScheme = useColorScheme();
  const normalizedMode = normalizeThemeMode(mode);
  const resolvedScheme = resolveThemeScheme(normalizedMode, systemScheme);

  const value = useMemo(() => {
    const paletteKey = normalizedMode === 'system' ? resolvedScheme : normalizedMode;
    const isSky = paletteKey === 'sky-light' || paletteKey === 'sky-dark';
    const isRetro = paletteKey === 'retro';
    return {
      colors: PALETTES[paletteKey] || dark,
      mode: normalizedMode,
      resolvedScheme,
      isSky,
      isRetro,
      fonts: isRetro ? THEME_FONTS.retro : isSky ? THEME_FONTS.sky : THEME_FONTS.default,
    };
  }, [normalizedMode, resolvedScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
