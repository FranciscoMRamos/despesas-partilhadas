import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';

const light = {
  bg: '#F5F6F8',
  card: '#FFFFFF',
  cardAlt: '#F0F2F5',
  text: '#111827',
  muted: '#6B7280',
  faint: '#9CA3AF',
  border: '#E5E7EB',
  primary: '#3F5BD8',
  primarySoft: '#E8ECFB',
  onPrimary: '#FFFFFF',
  positive: '#15803D',
  positiveSoft: '#E6F4EA',
  negative: '#C2410C',
  negativeSoft: '#FCEDE6',
  danger: '#DC2626',
  overlay: 'rgba(17,24,39,0.4)',
};

const dark: typeof light = {
  bg: '#0C0E13',
  card: '#161A22',
  cardAlt: '#1E232D',
  text: '#F3F4F6',
  muted: '#9CA3AF',
  faint: '#6B7280',
  border: '#262C38',
  primary: '#7B93F5',
  primarySoft: '#1F2645',
  onPrimary: '#0C0E13',
  positive: '#4ADE80',
  positiveSoft: '#13291C',
  negative: '#FB923C',
  negativeSoft: '#2E1D12',
  danger: '#F87171',
  overlay: 'rgba(0,0,0,0.6)',
};

export type Colors = typeof light;

interface ThemeState {
  colors: Colors;
  dark: boolean;
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeState>({ colors: light, dark: false, mode: 'system', setMode: () => {} });
const KEY = 'theme-mode';

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
      })
      .catch(() => {});
  }, []);

  const value = useMemo(() => {
    const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';
    return {
      colors: isDark ? dark : light,
      dark: isDark,
      mode,
      setMode: (m: ThemeMode) => {
        setModeState(m);
        AsyncStorage.setItem(KEY, m).catch(() => {});
      },
    };
  }, [mode, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
