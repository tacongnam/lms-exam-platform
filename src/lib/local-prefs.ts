'use client';

export interface MetroAccentOption {
  id: string;
  label: string;
  hex: string;
  hoverHex: string;
}

export const METRO_ACCENTS: MetroAccentOption[] = [
  { id: 'cyan', label: 'Cyan', hex: '#008299', hoverHex: '#006E82' },
  { id: 'cobalt', label: 'Cobalt', hex: '#0050EF', hoverHex: '#0041C4' },
  { id: 'emerald', label: 'Emerald', hex: '#008A00', hoverHex: '#006E00' },
  { id: 'purple', label: 'Purple', hex: '#5133AB', hoverHex: '#42288E' },
  { id: 'orange', label: 'Orange', hex: '#D24726', hoverHex: '#B33B1F' },
  { id: 'crimson', label: 'Crimson', hex: '#AC193D', hoverHex: '#8E1432' },
];

const ACCENT_KEY = 'scholar_metro_accent';
const NOTES_KEY = 'scholar_local_scratchpad';
const EXAM_FONT_PX_KEY = 'scholar_exam_font_px';

export const EXAM_FONT_STEPS = [12, 14, 16, 18, 20, 22, 24, 26] as const;
export type ExamFontPx = (typeof EXAM_FONT_STEPS)[number];

export function getSavedAccentId(): string {
  if (typeof window === 'undefined') return 'cyan';
  try {
    const val = window.localStorage.getItem(ACCENT_KEY);
    if (val && METRO_ACCENTS.some((a) => a.id === val)) return val;
  } catch {
    // ignore storage errors
  }
  return 'cyan';
}

export function saveAccentId(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACCENT_KEY, id);
    const found = METRO_ACCENTS.find((a) => a.id === id) ?? METRO_ACCENTS[0];
    document.documentElement.style.setProperty('--role-primary', found.hex);
    document.documentElement.style.setProperty('--role-accent', found.hex);
    document.documentElement.style.setProperty('--metro-accent', found.hex);
    document.documentElement.style.setProperty('--metro-accent-hover', found.hoverHex);
  } catch {
    // ignore storage errors
  }
}

export function getLocalNotes(scope: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(`${NOTES_KEY}:${scope}`) ?? '';
  } catch {
    return '';
  }
}

export function saveLocalNotes(scope: string, text: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${NOTES_KEY}:${scope}`, text);
  } catch {
    // ignore storage errors
  }
}

export function getExamFontPx(): number {
  if (typeof window === 'undefined') return 16;
  try {
    const raw = Number(window.localStorage.getItem(EXAM_FONT_PX_KEY));
    if (Number.isFinite(raw) && raw >= 12 && raw <= 28) return raw;
  } catch {
    // ignore
  }
  return 16;
}

export function saveExamFontPx(px: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EXAM_FONT_PX_KEY, String(Math.min(28, Math.max(12, px))));
  } catch {
    // ignore
  }
}
