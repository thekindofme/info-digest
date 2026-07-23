#!/usr/bin/env node
import { Store } from '../web/src/store.js';
import { loadRegistry } from '../web/src/registry.js';
import { buildSite, buildDesigns } from '../web/src/build.js';
import { enrichPending } from './content.js';
import { summarizePending } from './digest-runner.js';
import { join } from 'node:path';
import { summarizeItemsWithOpenCode } from './semantic-summarizer.js';

const [root, date, mode] = process.argv.slice(2);
if (!root || !date) throw new Error('usage: node desktop/backfill-content.js <content-root> <YYYY-MM-DD>');
const store = new Store(join(root, 'data'));
const targets = store.allItems().filter((item) => item.digestDate === date && (
  mode === '--force-semantic'
    ? ['summarized', 'pending'].includes(item.status) && ['article', 'transcript', 'feed-fallback'].includes(item.contentKind) && item.summaryMethod !== 'opencode-semantic'
    : item.status === 'summarized' && !item.contentKind
));
for (const item of targets) { item.status = 'pending'; store.writeItem(item); }
console.log(`Backfilling source content for ${targets.length} items…`);
const result = await enrichPending(store, { concurrency: 3, semanticFn: (records, options) => summarizeItemsWithOpenCode(records, { ...options, log: console.error }), log: console.error });
const fallback = summarizePending(store, date);
const registry = loadRegistry(join(root, 'data', 'sources.yaml'));
const stats = buildSite(registry, store, join(root, 'site'));
await buildDesigns(registry, store, join(root, 'site'), { log: console.error });
console.log(JSON.stringify({ ...result, fallback, ...stats }, null, 2));
