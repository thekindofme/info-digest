export const THEME_STORAGE_KEY = 'info-digest.theme';
export function readTheme(storage) { const value = storage.getItem(THEME_STORAGE_KEY); return value === 'dark' || value === 'light' ? value : null; }
export function nextTheme(current, prefersDark = false) { return (current ?? (prefersDark ? 'dark' : 'light')) === 'dark' ? 'light' : 'dark'; }
