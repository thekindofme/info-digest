import { join } from 'node:path';
import { parseFeed } from './feedparse.js';
import { resolveFeedUrl, loadFeedCache, saveFeedCache } from './feeds.js';
import { itemId, canonicalUrl } from './store.js';
import { localDate } from './date.js';

const UA = 'info-digest/0.1 (+personal feed reader)';

/**
 * Fetch all sources, write new items as status=pending. Returns a report:
 * { newItems: [...], errors: [{sourceId, error}], checked: n }
 * Failures on one source never abort the run.
 */
export async function fetchAll(registry, store, {
  fetchFn = fetch,
  today = localDate(),
  maxAgeDays = 7,
  log = () => {},
} = {}) {
  const cachePath = join(store.dataDir, 'feed-cache.json');
  const cache = loadFeedCache(cachePath);
  const state = store.loadState();
  const report = { newItems: [], errors: [], checked: 0 };

  for (const source of registry.sources) {
    if (source.type === 'x' || source.feedless) continue; // handled agentically by the skill
    report.checked++;
    try {
      let feedUrl = cache[source.id] ?? (await resolveFeedUrl(source, { fetchFn }));
      if (!feedUrl) throw new Error('could not resolve feed URL');
      cache[source.id] = feedUrl;

      const res = await fetchFn(feedUrl, { headers: { 'user-agent': UA } });
      if (!res.ok) throw new Error(`feed HTTP ${res.status}`);
      const entries = parseFeed(await res.text());

      const seen = new Set(state.seen[source.id] ?? []);
      const fresh = entries.filter((e) => {
        if (seen.has(e.guid)) return false;
        if (e.published && ageDays(e.published, today) > maxAgeDays) return false;
        return true;
      });

      for (const entry of fresh) {
        const id = itemId(entry.url);
        if (store.hasItem(id)) { seen.add(entry.guid); continue; }
        const item = {
          id,
          sourceId: source.id,
          sourceType: source.type,
          sourceName: source.name,
          title: entry.title,
          url: canonicalUrl(entry.url),
          published: entry.published,
          durationSec: entry.durationSec,
          description: entry.description,
          discoveredVia: 'feed',
          status: 'pending',
          digestDate: today,
          fetchedAt: new Date().toISOString(),
        };
        store.writeItem(item);
        report.newItems.push(item);
        seen.add(entry.guid);
      }
      // Keep the seen-set bounded: current feed guids + previously seen, cap 500.
      state.seen[source.id] = [...new Set([...entries.map((e) => e.guid), ...seen])].slice(0, 500);
      log(`${source.id}: ${fresh.length} new / ${entries.length} in feed`);
    } catch (err) {
      report.errors.push({ sourceId: source.id, error: String(err.message ?? err) });
      log(`${source.id}: ERROR ${err.message}`);
    }
  }

  state.lastRun = new Date().toISOString();
  store.saveState(state);
  saveFeedCache(cachePath, cache);
  return report;
}

export function ageDays(publishedIso, todayYmd) {
  const pub = new Date(publishedIso).getTime();
  const today = new Date(`${todayYmd}T23:59:59Z`).getTime();
  return (today - pub) / 86_400_000;
}
