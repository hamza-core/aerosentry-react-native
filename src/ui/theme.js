import { MD3DarkTheme, MD3LightTheme } from 'react-native-paper';

// PRESENTATION - Android look: Material Design 3. One blue, tinted surfaces, rounded cards.
// `status` holds the three colours Material does not have.
export const lightTheme = {
  ...MD3LightTheme,
  roundness: 3,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#0B57D0',
    onPrimary: '#FFFFFF',
    primaryContainer: '#D3E3FD',
    onPrimaryContainer: '#041E49',
    secondaryContainer: '#D3E3FD',
    onSecondaryContainer: '#041E49',
    background: '#F7F9FC',
    surface: '#FFFFFF',
    surfaceVariant: '#E7ECF5',
    onSurface: '#1B1C1F',
    onSurfaceVariant: '#444952',
    outline: '#747983',
    outlineVariant: '#D8DCE4',
    error: '#B3261E',
    errorContainer: '#F9DEDC',
    onErrorContainer: '#410E0B',
    elevation: { ...MD3LightTheme.colors.elevation, level1: '#FFFFFF', level2: '#EEF3FB' },
  },
  status: { success: '#146C2E', warning: '#A35200', warningContainer: '#FFEBD2', video: '#1F2226' },
};

export const darkTheme = {
  ...MD3DarkTheme,
  roundness: 3,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#A8C7FA',
    onPrimary: '#062E6F',
    primaryContainer: '#0842A0',
    onPrimaryContainer: '#D3E3FD',
    secondaryContainer: '#004A77',
    onSecondaryContainer: '#C2E7FF',
    background: '#111316',
    surface: '#1D2024',
    surfaceVariant: '#33363C',
    onSurface: '#E3E2E6',
    onSurfaceVariant: '#C4C7CF',
    outline: '#8E919A',
    outlineVariant: '#3F434A',
    error: '#F2B8B5',
    errorContainer: '#8C1D18',
    onErrorContainer: '#F9DEDC',
    elevation: { ...MD3DarkTheme.colors.elevation, level1: '#1D2024', level2: '#22262B' },
  },
  status: { success: '#6DD58C', warning: '#FFB871', warningContainer: '#4A2C0A', video: '#000000' },
};
