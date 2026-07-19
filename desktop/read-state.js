export const READ_STORAGE_KEY = 'info-digest.read-items.v1';

export function loadReadIds(storage) {
  try {
    const value = JSON.parse(storage.getItem(READ_STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
  } catch { return new Set(); }
}

export function saveReadIds(storage, ids) {
  storage.setItem(READ_STORAGE_KEY, JSON.stringify([...ids].sort()));
}

export function markRead(storage, ids, id) {
  if (!id || ids.has(id)) return false;
  ids.add(id); saveReadIds(storage, ids); return true;
}
