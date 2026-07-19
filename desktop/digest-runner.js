import { join } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadRegistry } from '../web/src/registry.js';
import { Store } from '../web/src/store.js';
import { fetchAll } from '../web/src/fetch.js';
import { buildSite, buildDesigns } from '../web/src/build.js';
import { enrichPending, synthesizeTakeaway } from './content.js';
import { generateDailyBrief } from './daily-brief.js';
import { assignMissingTopics } from './topics.js';
import { summarizeItemsWithOpenCode } from './semantic-summarizer.js';

export function summarizePending(store, date = new Date().toISOString().slice(0, 10)) {
  let count = 0;
  for (const item of store.allItems()) {
    if (item.status !== 'pending') continue;
    const description = clean(item.description) || `${item.title} from ${item.sourceName}.`;
    item.oneLiner = feedTakeaway(item.title, description);
    item.takeawayVersion = 2;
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
  const content = await enrichPending(store, { fetchFn, semanticFn: (records) => summarizeItemsWithOpenCode(records, { log }), log });
  const summarized = summarizePending(store);
  const topicsAssigned = assignMissingTopics(store, { date: new Date().toISOString().slice(0, 10) });
  const takeawaysUpgraded = upgradeGeneratedTakeaways(store);
  ensureBrief(store, dataDir);
  const stats = buildSite(registry, store, siteDir);
  await buildDesigns(registry, store, siteDir, { log });
  return { ...stats, fetched: report.newItems.length, enriched: content.enriched, semanticSummaries: content.semantic, fallbackSummaries: summarized, topicsAssigned, takeawaysUpgraded, errors: report.errors };
}

export function upgradeGeneratedTakeaways(store) {
  let count = 0;
  for (const item of store.allItems()) {
    if (!item.contentKind || item.takeawayVersion === 2 || !item.summary) continue;
    item.oneLiner = feedTakeaway(item.title, item.summary);
    item.takeawayVersion = 2;
    store.writeItem(item);
    count++;
  }
  return count;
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
function feedTakeaway(title, value) {
  const sentences = value.match(/[^.!?]+(?:[.!?]+|$)/g)?.map((sentence, index) => ({ sentence: sentence.trim(), index, score: 0 })).filter(({ sentence }) => sentence.length) ?? [];
  return synthesizeTakeaway(sentences, title);
}
