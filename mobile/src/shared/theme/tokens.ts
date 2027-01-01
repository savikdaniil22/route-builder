export const colors = {
  background: '#F7FAFB',
  surface: '#FFFFFF',
  text: '#16232E',
  mutedText: '#6B7C8A',
  border: '#DFE5E9',
  accent: '#0D6E76',
  accentSurface: '#E3F0F1',
  inactive: '#EEF1F3',
  indexMarker: '#BFCCD2',
} as const;

export const spacing = {
  compact: 6,
  control: 10,
  section: 12,
  screen: 14,
  card: 16,
} as const;

export const radii = {
  thumbnail: 8,
  control: 10,
  button: 12,
  card: 16,
} as const;

export const fontFamilies = {
  body: 'Heebo_400Regular',
  medium: 'Heebo_500Medium',
  strong: 'Heebo_700Bold',
  heavy: 'Heebo_800ExtraBold',
  mono: 'IBMPlexMono_400Regular',
  monoMedium: 'IBMPlexMono_500Medium',
} as const;

export const typography = {
  caption: { fontSize: 12, lineHeight: 16 },
  label: { fontSize: 14, lineHeight: 20 },
  body: { fontSize: 15, lineHeight: 23 },
} as const;
