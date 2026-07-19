import { readFileSync, renameSync, writeFileSync } from 'node:fs';

export function loadUserState(path) {
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    return { version: 1, favorites: [...new Set((value.favorites ?? []).filter((id) => typeof id === 'string'))] };
  } catch { return { version: 1, favorites: [] }; }
}

export function toggleFavorite(path, id) {
  const state = loadUserState(path);
  const favorites = new Set(state.favorites);
  if (favorites.has(id)) favorites.delete(id); else favorites.add(id);
  const next = { version: 1, favorites: [...favorites].sort(), updatedAt: new Date().toISOString() };
  const temporary = `${path}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`);
  renameSync(temporary, path);
  return next;
}
