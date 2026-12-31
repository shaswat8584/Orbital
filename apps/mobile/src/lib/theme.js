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

export const inkLight = {
  page: '#F1F1F3',
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceHover: '#F3F3F5',
  surfaceActive: '#E7E7EA',
  border: '#DEDEE2',
  edge: '#161616',
  banner: '#F3F3F5',
  textPrimary: '#161616',
  textSecondary: '#4A4A4F',
  textMuted: '#66666C',
  accent: '#161616',
  accentHover: '#3A3A3D',
  accentFill: '#161616',
  onAccent: '#FFFFFF',
  success: '#1F7A4D',
  warning: '#8F5B0A',
  danger: '#C2382F',
};

export const inkDark = {
  page: '#101315',
  background: '#1A1E21',
  surface: '#1F2428',
  surfaceHover: '#282E33',
  surfaceActive: '#343B41',
  border: '#363D43',
  edge: '#5A6269',
  banner: '#282E33',
  textPrimary: '#F0EAE4',
  textSecondary: '#C4BEB8',
  textMuted: '#A19D98',
  accent: '#EDE5DD',
  accentHover: '#FFFFFF',
  accentFill: '#E0D8D0',
  onAccent: '#1A1E21',
  success: '#8CCBA5',
  warning: '#E5B869',
  danger: '#F2938C',
};

export const sketchLime = {
  page: '#ECEEF2',
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceHover: '#F5F6F1',
  surfaceActive: '#F5F7DA',
  border: '#D6D8D0',
  ink: '#1E1F1C',
  edge: '#1E1F1C',
  headerBg: '#A6DAD3',
  navBg: '#A6DAD3',
  textPrimary: '#1E1F1C',
  textSecondary: '#45473F',
  textMuted: '#5D6057',
  accent: '#1E1F1C',
  accentHover: '#3A3C36',
  accentFill: '#E4EA94',
  onAccent: '#1E1F1C',
  success: '#2F7A3A',
  warning: '#8A5A0A',
  danger: '#C2382F',
  tints: {
    pop: '#E4EA94',
    popDeep: '#D3DC6A',
    popSoft: '#F5F7DA',
    sea: '#A6DAD3',
    seaDeep: '#78C1B7',
    mark: '#3F8F2E',
    inner: '#FFFFFF',
  },
};

export const sketchCitrus = {
  page: '#ECEEF2',
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceHover: '#F5F6F1',
  surfaceActive: '#FDEBD9',
  border: '#D6D8D0',
  ink: '#1E1F1C',
  edge: '#1E1F1C',
  headerBg: '#2AA3A6',
  navBg: '#2AA3A6',
  textPrimary: '#1E1F1C',
  textSecondary: '#45473F',
  textMuted: '#5D6057',
  accent: '#1E1F1C',
  accentHover: '#3A3C36',
  accentFill: '#F7B87A',
  onAccent: '#1E1F1C',
  success: '#2F7A3A',
  warning: '#8A5A0A',
  danger: '#C2382F',
  tints: {
    pop: '#F7B87A',
    popDeep: '#F2A158',
    popSoft: '#FDEBD9',
    sea: '#2AA3A6',
    seaDeep: '#1F8A8D',
    mark: '#1F8A8D',
    under: '#F7B87A',
    inner: '#FFFFFF',
  },
};

export const lagoonDark = {
  page: '#0B1E25',
  background: '#0F2730',
  surface: '#163541',
  surfaceHover: '#1D4250',
  surfaceActive: '#24505F',
  border: '#24495A',
  headerBg: '#0B1E25',
  navBg: '#0B1E25',
  textPrimary: '#EDE9E3',
  textSecondary: '#BFCBCD',
  textMuted: '#96AAAF',
  accent: '#8CC3D3',
  accentHover: '#A8D4E1',
  accentFill: '#3D7183',
  onAccent: '#F3EFEA',
  success: '#8CD0A8',
  warning: '#E8C07A',
  danger: '#F29A8E',
  tints: {
    teal: '#3F7587',
    bone: '#D8D2CA',
    boneBg: '#EAE5DE',
    boneInk: '#102830',
    night: '#0B1E25',
    inner: '#0F2730',
  },
};

export const comic = {
  page: '#F2F2F2',
  background: '#FEFAE8',
  surface: '#FEFAE8',
  surfaceHover: '#FFF3B8',
  surfaceActive: '#FFE866',
  border: '#C9C2A8',
  ink: '#212121',
  edge: '#212121',
  dot: 'rgba(0, 0, 0, 0.08)',
  headerBg: '#FFD900',
  navBg: '#1F6EC2',
  textPrimary: '#212121',
  textSecondary: '#383838',
  textMuted: '#525252',
  accent: '#1D5FA8',
  accentHover: '#174E8B',
  accentFill: '#FFD900',
  onAccent: '#212121',
  success: '#1E6B34',
  warning: '#8A5A0A',
  danger: '#B71F1F',
  tints: {
    red: '#D92B2B',
    blue: '#2B80D9',
    yellow: '#FFD900',
    inner: '#FFFFFF',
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
  { value: 'ink-light', label: 'Ink light', swatches: ['#111111', '#5A6269', '#DEDEE2', '#FFFFFF'] },
  { value: 'ink-dark', label: 'Ink dark', swatches: ['#0B0D0E', '#1F2428', '#5A6269', '#E0D8D0'] },
  { value: 'sketch-lime', label: 'Sketch lime', swatches: ['#1E1F1C', '#E4EA94', '#A6DAD3', '#FFFFFF'] },
  { value: 'sketch-citrus', label: 'Sketch citrus', swatches: ['#1E1F1C', '#F7B87A', '#2AA3A6', '#FFFFFF'] },
  { value: 'lagoon-dark', label: 'Lagoon dark', swatches: ['#0F2730', '#3A5864', '#4C8395', '#D8D2CA'] },
  { value: 'comic', label: 'Comic', swatches: ['#212121', '#FFD900', '#D92B2B', '#2B80D9', '#FEFAE8'] },
  { value: 'retro', label: 'Retro', swatches: ['#3B2622', '#F6BE96', '#A9D9BC', '#A9CBEE', '#CDB8EA'] },
];

const PALETTES = {
  dark,
  light,
  'sky-light': skyLight,
  'sky-dark': skyDark,
  'ink-light': inkLight,
  'ink-dark': inkDark,
  'sketch-lime': sketchLime,
  'sketch-citrus': sketchCitrus,
  'lagoon-dark': lagoonDark,
  comic,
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
  ink: {
    body: 'Nunito_500Medium',
    medium: 'Nunito_500Medium',
    semibold: 'Nunito_600SemiBold',
    bold: 'Nunito_700Bold',
    heading: 'Nunito_700Bold',
  },
  sketch: {
    body: 'Nunito_500Medium',
    medium: 'Nunito_500Medium',
    semibold: 'Nunito_600SemiBold',
    bold: 'Nunito_700Bold',
    heading: 'Nunito_700Bold',
  },
  lagoon: {
    body: 'PlusJakartaSans_400Regular',
    medium: 'PlusJakartaSans_500Medium',
    semibold: 'PlusJakartaSans_600SemiBold',
    bold: 'PlusJakartaSans_700Bold',
    heading: 'PlusJakartaSans_700Bold',
  },
  comic: {
    body: 'Nunito_500Medium',
    medium: 'Nunito_500Medium',
    semibold: 'Nunito_600SemiBold',
    bold: 'Nunito_700Bold',
    heading: 'Nunito_700Bold',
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
  isInk: false,
  isSketch: false,
  isLagoon: false,
  isComic: false,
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
    const isInk = paletteKey === 'ink-light' || paletteKey === 'ink-dark';
    const isSketch = paletteKey === 'sketch-lime' || paletteKey === 'sketch-citrus';
    const isLagoon = paletteKey === 'lagoon-dark';
    const isComic = paletteKey === 'comic';
    const isRetro = paletteKey === 'retro';
    return {
      colors: PALETTES[paletteKey] || dark,
      mode: normalizedMode,
      resolvedScheme,
      isSky,
      isInk,
      isSketch,
      isLagoon,
      isComic,
      isRetro,
      fonts: isRetro
        ? THEME_FONTS.retro
        : isComic
          ? THEME_FONTS.comic
          : isLagoon
            ? THEME_FONTS.lagoon
            : isSketch
              ? THEME_FONTS.sketch
              : isInk
                ? THEME_FONTS.ink
                : isSky
                  ? THEME_FONTS.sky
                  : THEME_FONTS.default,
    };
  }, [normalizedMode, resolvedScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
