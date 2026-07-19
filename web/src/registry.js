import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export const SOURCE_TYPES = ['youtube', 'podcast', 'blog', 'x'];
export const ENTITY_TYPES = ['person', 'company'];

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;

/** Load and validate the source registry. Throws with a list of problems if invalid. */
export function loadRegistry(path) {
  const raw = parse(readFileSync(path, 'utf8'));
  return validateRegistry(raw);
}

/** Validate a parsed registry object. Returns normalized registry or throws. */
export function validateRegistry(raw) {
  const errors = [];
  const sources = raw?.sources ?? [];
  const entities = raw?.entities ?? [];
  if (!Array.isArray(sources)) errors.push('sources must be an array');
  if (!Array.isArray(entities)) errors.push('entities must be an array');

  const ids = new Set();
  const checkId = (id, where) => {
    if (!id || !ID_RE.test(id)) errors.push(`${where}: bad id ${JSON.stringify(id)}`);
    else if (ids.has(id)) errors.push(`${where}: duplicate id "${id}"`);
    ids.add(id);
  };

  for (const s of Array.isArray(sources) ? sources : []) {
    checkId(s.id, `source ${s.name ?? '?'}`);
    if (!SOURCE_TYPES.includes(s.type)) errors.push(`source ${s.id}: bad type "${s.type}"`);
    if (!s.name) errors.push(`source ${s.id}: missing name`);
    if (!s.url || !/^https?:\/\//.test(s.url)) errors.push(`source ${s.id}: bad url`);
    if (s.feed && !/^https?:\/\//.test(s.feed)) errors.push(`source ${s.id}: bad feed url`);
  }
  for (const e of Array.isArray(entities) ? entities : []) {
    checkId(e.id, `entity ${e.name ?? '?'}`);
    if (!ENTITY_TYPES.includes(e.type)) errors.push(`entity ${e.id}: bad type "${e.type}"`);
    if (!e.name) errors.push(`entity ${e.id}: missing name`);
    if (e.aliases && !Array.isArray(e.aliases)) errors.push(`entity ${e.id}: aliases must be array`);
  }
  if (errors.length) throw new Error(`Invalid registry:\n  ${errors.join('\n  ')}`);

  return {
    vaultPath: raw.vault_path ?? null,
    sources: sources.map((s) => ({ feed: null, ...s })),
    entities: entities.map((e) => ({ aliases: [], ...e })),
  };
}
