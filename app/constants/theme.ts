export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textFaint: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  primarySoft: string;
  gold: string;
  goldSoft: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  plotBg: string;
  grid: string;
  axis: string;
  signal: string;
  signalAlt: string;
  selection: string;
  silence: string;
  cursor: string;
  ink: string;
  onInk: string;
  inkAccent: string;
  inkText: string;
  tiles: string[];
  foil: string;
  night: string;
  glow: string;
}

export const Colors: { light: Palette; dark: Palette } = {
  light: {
    bg: '#F1E7CF',
    surface: 'rgba(255,250,236,0.78)',
    surfaceAlt: 'rgba(226,212,176,0.55)',
    border: 'rgba(122,92,30,0.18)',
    borderStrong: 'rgba(122,92,30,0.38)',
    text: '#0E2A23',
    textMuted: '#4B665C',
    textFaint: '#86958B',
    primary: '#0E5A48',
    primaryPressed: '#084336',
    onPrimary: '#FBF1D6',
    primarySoft: 'rgba(14,90,72,0.10)',
    gold: '#A27620',
    goldSoft: 'rgba(162,118,32,0.14)',
    success: '#21734A',
    successSoft: 'rgba(33,115,74,0.12)',
    danger: '#A8321F',
    dangerSoft: 'rgba(168,50,31,0.10)',
    warning: '#9A5E12',
    warningSoft: 'rgba(154,94,18,0.12)',
    plotBg: 'rgba(255,250,236,0.7)',
    grid: 'rgba(122,92,30,0.14)',
    axis: '#6B8077',
    signal: '#0E5A48',
    signalAlt: '#A27620',
    selection: 'rgba(162,118,32,0.25)',
    silence: 'rgba(14,90,72,0.10)',
    cursor: '#A8321F',
    ink: '#0A2620',
    onInk: '#FFFFFF',
    inkAccent: '#E3BE63',
    inkText: '#F5E7BE',
    tiles: ['#284E46', '#323232', '#783E3E', '#463E78', '#625137'],
    foil: '#C99A35',
    night: '#0A2620',
    glow: 'rgba(201,154,53,0.22)',
  },
  dark: {
    bg: '#03130E',
    surface: 'rgba(10,40,32,0.58)',
    surfaceAlt: 'rgba(24,62,50,0.55)',
    border: 'rgba(226,189,98,0.14)',
    borderStrong: 'rgba(226,189,98,0.34)',
    text: '#F2E8CC',
    textMuted: '#A3BBAF',
    textFaint: '#698578',
    primary: '#E2BD62',
    primaryPressed: '#C9A24A',
    onPrimary: '#05201A',
    primarySoft: 'rgba(226,189,98,0.12)',
    gold: '#E2BD62',
    goldSoft: 'rgba(226,189,98,0.13)',
    success: '#7DCFA0',
    successSoft: 'rgba(125,207,160,0.12)',
    danger: '#EE8770',
    dangerSoft: 'rgba(238,135,112,0.12)',
    warning: '#E9B464',
    warningSoft: 'rgba(233,180,100,0.12)',
    plotBg: 'rgba(2,16,12,0.55)',
    grid: 'rgba(226,189,98,0.10)',
    axis: '#86A598',
    signal: '#E8CB86',
    signalAlt: '#6CC3A4',
    selection: 'rgba(227,190,99,0.2)',
    silence: 'rgba(243,235,210,0.07)',
    cursor: '#EE8770',
    ink: '#061A15',
    onInk: '#FFFFFF',
    inkAccent: '#E3BE63',
    inkText: '#F5E7BE',
    tiles: ['#284E46', '#383838', '#783E3E', '#463E78', '#625137'],
    foil: '#F6DC92',
    night: '#020D0A',
    glow: 'rgba(226,189,98,0.18)',
  },
};

export const Fonts = {
  quran: 'AmiriQuran_400Regular',
  display: 'Amiri_400Regular',
  displayBold: 'Amiri_700Bold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  mono: 'monospace',
};

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const Radius = { sm: 8, md: 12, lg: 20, pill: 999 };
export const MaxContentWidth = 880;
export const WideBreakpoint = 1000;
