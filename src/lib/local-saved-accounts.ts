'use client';

export interface SavedLocalAccount {
  email: string;
  password: string;
  label?: string;
  lastUsedAt: number; // epoch ms
}

const STORAGE_KEY = 'scholar_saved_login_accounts_v1';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function getSavedAccounts(): SavedLocalAccount[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const valid = parsed.filter(
      (item): item is SavedLocalAccount =>
        item &&
        typeof item.email === 'string' &&
        typeof item.password === 'string' &&
        typeof item.lastUsedAt === 'number' &&
        now - item.lastUsedAt <= SEVEN_DAYS_MS
    );
    if (valid.length !== parsed.length) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(valid));
    }
    return valid.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  } catch {
    return [];
  }
}

export function saveLocalAccount(account: { email: string; password: string; label?: string }): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = getSavedAccounts().filter(
      (a) => a.email.toLowerCase() !== account.email.toLowerCase()
    );
    const next: SavedLocalAccount[] = [
      {
        email: account.email.trim(),
        password: account.password,
        label: account.label?.trim() || account.email.split('@')[0],
        lastUsedAt: Date.now(),
      },
      ...existing,
    ].slice(0, 6);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function removeLocalAccount(email: string): SavedLocalAccount[] {
  if (typeof window === 'undefined') return [];
  try {
    const next = getSavedAccounts().filter(
      (a) => a.email.toLowerCase() !== email.toLowerCase()
    );
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function getDaysRemaining(lastUsedAt: number): number {
  const remainingMs = SEVEN_DAYS_MS - (Date.now() - lastUsedAt);
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}
