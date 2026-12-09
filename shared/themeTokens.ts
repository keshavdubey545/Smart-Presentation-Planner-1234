export type ThemeMode = 'light' | 'dark' | 'system';
export type FontChoice = 'rounded' | 'sans' | 'handwritten' | 'serif' | 'dyslexia';
export type PageAccentKey = 'setup' | 'outline' | 'notes' | 'export';

export interface ThemePalette {
  bgCanvas: string;
  bgSurface: string;
  bgSubtle: string;
  textPrimary: string;
  textSecondary: string;
  borderSubtle: string;
  accentTextOnButton: string;
  accents: Record<PageAccentKey, string>;
  accentsBorder: Record<PageAccentKey, string>;
  accentTexts: Record<PageAccentKey, string>;
  accentsSoft: Record<PageAccentKey, string>;
  semantic: {
    successText: string;
    successBg: string;
    warningText: string;
    warningBg: string;
    errorText: string;
    errorBg: string;
  };
}

/**
 * Light-shaded pastel palette paired with crisp slate-indigo ink (zero pure #000 or near-black).
 * Dark mode uses soft medium-dark muted indigo (#23273F / #2C314E / #363C5E).
 */
export const THEME_PALETTES: Record<'light' | 'dark', ThemePalette> = {
  light: {
    bgCanvas: '#F7F9FE',
    bgSurface: '#FFFFFF',
    bgSubtle: '#EEF2FA',
    textPrimary: '#1E2642',
    textSecondary: '#4D5878',
    borderSubtle: '#D8E2F3',
    accentTextOnButton: '#1E2642',
    accents: {
      setup: '#FFCDBE', // Soft Peach-Blush
      outline: '#C5D7FF', // Soft Sky-Periwinkle
      notes: '#B3ECE0', // Soft Mint-Seafoam
      export: '#E5CCFF', // Soft Lavender-Lilac
    },
    accentsBorder: {
      setup: '#F29D84',
      outline: '#8EB0FB',
      notes: '#68CBB7',
      export: '#C59BF5',
    },
    accentTexts: {
      setup: '#A23E24', // Warm Coral-Sienna
      outline: '#2D4CB8', // Periwinkle-Cobalt
      notes: '#116D5B', // Calm Sage-Teal
      export: '#6C39A6', // Soft Plum-Violet
    },
    accentsSoft: {
      setup: '#FFF1EC',
      outline: '#EEF4FF',
      notes: '#E9FAF4',
      export: '#F5EEFF',
    },
    semantic: {
      successText: '#146E45',
      successBg: '#E7F8EF',
      warningText: '#8A4B00',
      warningBg: '#FFF4DD',
      errorText: '#B3243B',
      errorBg: '#FDECEF',
    },
  },
  dark: {
    bgCanvas: '#23273F',
    bgSurface: '#2C314E',
    bgSubtle: '#363C5E',
    textPrimary: '#F3F5FC',
    textSecondary: '#C8CEE8',
    borderSubtle: '#49527B',
    accentTextOnButton: '#1E2642',
    accents: {
      setup: '#FFB9A4', // Light Peach
      outline: '#B2C8FF', // Light Periwinkle
      notes: '#8DEBD6', // Light Mint
      export: '#E5B8FF', // Light Lavender
    },
    accentsBorder: {
      setup: '#FFB9A4',
      outline: '#B2C8FF',
      notes: '#8DEBD6',
      export: '#E5B8FF',
    },
    accentTexts: {
      setup: '#FFB9A4',
      outline: '#B2C8FF',
      notes: '#8DEBD6',
      export: '#E5B8FF',
    },
    accentsSoft: {
      setup: '#44323F',
      outline: '#343C66',
      notes: '#26444B',
      export: '#46324E',
    },
    semantic: {
      successText: '#6FE8B9',
      successBg: '#254443',
      warningText: '#FCD452',
      warningBg: '#463D2A',
      errorText: '#FDA4B1',
      errorBg: '#4A2C3B',
    },
  },
};

export const FONT_OPTIONS: Array<{
  id: FontChoice;
  label: string;
  description: string;
  family: string;
}> = [
  {
    id: 'rounded',
    label: 'Playful Rounded',
    description: 'Quicksand — warm & approachable',
    family: '"Quicksand", "Plus Jakarta Sans", sans-serif',
  },
  {
    id: 'sans',
    label: 'Clean Sans',
    description: 'Plus Jakarta Sans — crisp & modern',
    family: '"Plus Jakarta Sans", sans-serif',
  },
  {
    id: 'handwritten',
    label: 'Handwritten',
    description: 'Patrick Hand — notebook marker feel',
    family: '"Patrick Hand", "Quicksand", sans-serif',
  },
  {
    id: 'serif',
    label: 'Classic Serif',
    description: 'Lora — crisp editorial clarity',
    family: '"Lora", Georgia, serif',
  },
  {
    id: 'dyslexia',
    label: 'Dyslexia-Friendly',
    description: 'Atkinson Hyperlegible — distinct letterforms',
    family: '"Atkinson Hyperlegible", sans-serif',
  },
];
