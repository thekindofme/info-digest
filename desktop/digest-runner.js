import { join } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadRegistry } from '../web/src/registry.js';
import { Store } from '../web/src/store.js';
import { fetchAll } from '../web/src/fetch.js';
import { buildSite, buildDesigns } from '../web/src/build.js';
import { enrichPending } from './content.js';
import { generateDailyBrief } from './daily-brief.js';
import { assignMissingTopics } from './topics.js';

export function summarizePending(store, date = new Date().toISOString().slice(0, 10)) {
  let count = 0;
  for (const item of store.allItems()) {
    if (item.status !== 'pending') continue;
    const description = clean(item.description) || `${item.title} from ${item.sourceName}.`;
    item.oneLiner = firstSentence(description);
    item.summary = description;
    item.keyPoints = [description.slice(0, 300)];
    item.whyItMatters = item.contentError
      ? 'Full source content could not be retrieved; this summary uses publisher feed metadata only.'
      : 'New from a source you follow.';
    item.contentKind = 'feed-fallback';
    item.topics = item.topics ?? [];
    item.people = item.people ?? [];
    item.companies = item.companies ?? [];
    item.digestDate = date;
    item.status = 'summarized';
    store.writeItem(item);
    count++;
  }
  return count;
}

export async function runDigest(root, { fetchFn = fetch, log = () => {} } = {}) {
  const dataDir = join(root, 'data');
  const siteDir = join(root, 'site');
  const registry = loadRegistry(join(dataDir, 'sources.yaml'));
  const store = new Store(dataDir);
  const report = await fetchAll(registry, store, { fetchFn, log });
  const content = await enrichPending(store, { fetchFn, log });
  const summarized = summarizePending(store);
  const topicsAssigned = assignMissingTopics(store, { date: new Date().toISOString().slice(0, 10) });
  ensureBrief(store, dataDir);
  const stats = buildSite(registry, store, siteDir);
  await buildDesigns(registry, store, siteDir, { log });
  return { ...stats, fetched: report.newItems.length, enriched: content.enriched, fallbackSummaries: summarized, topicsAssigned, errors: report.errors };
}

function ensureBrief(store, dataDir) {
  const date = new Date().toISOString().slice(0, 10);
  const items = store.allItems().filter((i) => i.status === 'summarized' && i.digestDate === date);
  if (!items.length) return;
  const text = generateDailyBrief(items);
  const dir = join(dataDir, 'briefs');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${date}.json`), JSON.stringify({ date, text }, null, 2) + '\n');
}

function clean(value = '') { return String(value).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
function firstSentence(value) {
  const sentence = value.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim() ?? value;
  if (sentence.length <= 160) return sentence;
  const clipped = sentence.slice(0, 157).replace(/\s+\S*$/, '').trim();
  return `${clipped || sentence.slice(0, 157)}…`;
}
