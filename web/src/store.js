import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { normalizeItemText } from './text.js';

export const ITEM_STATUSES = ['pending', 'summarized', 'skipped'];

/** Stable item id from canonical URL. */
export function itemId(url) {
  return createHash('sha1').update(canonicalUrl(url)).digest('hex').slice(0, 12);
}

/** Normalize URLs so the same content dedupes (strip tracking params, trailing slash, hash). */
export function canonicalUrl(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    const junk = [...u.searchParams.keys()].filter((k) =>
      /^(utm_|fbclid|gclid|ref$|si$|feature$)/.test(k)
    );
    junk.forEach((k) => u.searchParams.delete(k));
    u.searchParams.sort();
    if (u.pathname !== '/' && u.pathname.endsWith('/')) u.pathname = u.pathname.replace(/\/+$/, '');
    return u.toString();
  } catch {
    return String(url).trim();
  }
}

/** Validate an item object. Returns array of problems (empty = valid). */
export function validateItem(item) {
  const errs = [];
  const req = (k) => { if (!item?.[k]) errs.push(`missing ${k}`); };
  ['id', 'sourceId', 'sourceType', 'title', 'url', 'digestDate', 'status'].forEach(req);
  if (item?.status && !ITEM_STATUSES.includes(item.status)) errs.push(`bad status "${item.status}"`);
  if (item?.digestDate && !/^\d{4}-\d{2}-\d{2}$/.test(item.digestDate)) errs.push('bad digestDate');
  if (item?.published && Number.isNaN(new Date(item.published).getTime())) errs.push('bad published');
  if (item?.status === 'summarized') {
    if (!item.summary) errs.push('summarized item missing summary');
    if (!item.oneLiner) errs.push('summarized item missing oneLiner');
    else if (/\n/.test(item.oneLiner) || item.oneLiner.length > 160) errs.push('oneLiner must be a single line ≤160 chars');
    if (!Array.isArray(item.keyPoints) || !item.keyPoints.length) errs.push('summarized item missing keyPoints');
    if (!item.whyItMatters) errs.push('summarized item missing whyItMatters');
    if (!Array.isArray(item.topics)) errs.push('summarized item missing topics');
  }
  return errs;
}

export class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.itemsDir = join(dataDir, 'items');
    this.briefsDir = join(dataDir, 'briefs');
    this.statePath = join(dataDir, 'state.json');
    mkdirSync(this.itemsDir, { recursive: true });
    mkdirSync(this.briefsDir, { recursive: true });
  }

  loadState() {
    return existsSync(this.statePath)
      ? JSON.parse(readFileSync(this.statePath, 'utf8'))
      : { seen: {}, lastRun: null };
  }
  saveState(state) {
    writeFileSync(this.statePath, JSON.stringify(state, null, 2) + '\n');
  }

  itemPath(item) {
    const month = item.digestDate.slice(0, 7);
    return join(this.itemsDir, month, `${item.id}.json`);
  }
  writeItem(item) {
    const errs = validateItem(item);
    if (errs.length) throw new Error(`Invalid item ${item?.id}: ${errs.join(', ')}`);
    const p = this.itemPath(item);
    mkdirSync(join(p, '..'), { recursive: true });
    writeFileSync(p, JSON.stringify(item, null, 2) + '\n');
  }

  /** All items, newest digestDate first. */
  allItems() {
    const items = [];
    if (!existsSync(this.itemsDir)) return items;
    for (const month of readdirSync(this.itemsDir).sort()) {
      const dir = join(this.itemsDir, month);
      let files;
      try { files = readdirSync(dir); } catch { continue; }
      for (const f of files.filter((f) => f.endsWith('.json'))) {
        items.push(normalizeItemText(JSON.parse(readFileSync(join(dir, f), 'utf8'))));
      }
    }
    return items.sort(
      (a, b) => b.digestDate.localeCompare(a.digestDate) ||
        String(b.published ?? '').localeCompare(String(a.published ?? ''))
    );
  }

  pendingItems() {
    return this.allItems().filter((i) => i.status === 'pending');
  }

  hasItem(id) {
    if (!existsSync(this.itemsDir)) return false;
    for (const month of readdirSync(this.itemsDir)) {
      if (existsSync(join(this.itemsDir, month, `${id}.json`))) return true;
    }
    return false;
  }

  writeBrief(brief) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(brief?.date ?? '')) throw new Error('brief needs date YYYY-MM-DD');
    if (!brief.text) throw new Error('brief needs text');
    writeFileSync(join(this.briefsDir, `${brief.date}.json`), JSON.stringify(brief, null, 2) + '\n');
  }
  allBriefs() {
    if (!existsSync(this.briefsDir)) return [];
    return readdirSync(this.briefsDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join(this.briefsDir, f), 'utf8')))
      .sort((a, b) => b.date.localeCompare(a.date));
  }
}
