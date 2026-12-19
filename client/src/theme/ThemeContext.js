import React, { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import {
  DARK_COLORS,
  LIGHT_COLORS,
  RADII,
  SPACING,
} from './tokens';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const systemColorScheme = useColorScheme();
  const [mode, setMode] = useState('dark');
  const colors =
    mode === 'dark' || (mode === 'auto' && systemColorScheme === 'dark')
      ? DARK_COLORS
      : LIGHT_COLORS;

  const value = useMemo(
    () => ({ colors, radii: RADII, spacing: SPACING, mode, setMode }),
    [colors, mode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
