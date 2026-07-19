#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadRegistry } from '../src/registry.js';
import { Store, validateItem } from '../src/store.js';
import { fetchAll } from '../src/fetch.js';
import { buildSite, buildDesigns } from '../src/build.js';
import { diffVault } from '../src/vault-sync.js';
import { resolveFeedUrl, loadFeedCache, saveFeedCache } from '../src/feeds.js';
import { fetchYouTubeTranscript } from '../src/transcript.js';
import { fetchAvatars } from '../src/avatars.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'data');
const siteDir = join(root, 'site');

const [cmd, ...args] = process.argv.slice(2);

const commands = {
  async fetch() {
    const registry = loadRegistry(join(dataDir, 'sources.yaml'));
    const store = new Store(dataDir);
    const report = await fetchAll(registry, store, { log: console.error });
    console.log(JSON.stringify({
      new: report.newItems.map((i) => ({ id: i.id, sourceId: i.sourceId, title: i.title, url: i.url })),
      errors: report.errors,
      checked: report.checked,
    }, null, 2));
    if (report.errors.length === report.checked && report.checked > 0) process.exit(2);
  },

  async build() {
    const registry = loadRegistry(join(dataDir, 'sources.yaml'));
    const store = new Store(dataDir);
    const stats = buildSite(registry, store, siteDir);
    const designReport = await buildDesigns(registry, store, siteDir, { log: console.error });
    console.log(JSON.stringify({ ...stats, designs: designReport.designs }, null, 2));
  },

  async validate() {
    const registry = loadRegistry(join(dataDir, 'sources.yaml'));
    const store = new Store(dataDir);
    let bad = 0;
    for (const item of store.allItems()) {
      const errs = validateItem(item);
      if (errs.length) { bad++; console.error(`${item.id}: ${errs.join(', ')}`); }
    }
    console.log(`registry ok (${registry.sources.length} sources, ${registry.entities.length} entities); items: ${bad === 0 ? 'all valid' : `${bad} INVALID`}`);
    if (bad) process.exit(1);
  },

  async 'sync-vault'() {
    const registry = loadRegistry(join(dataDir, 'sources.yaml'));
    if (!registry.vaultPath) throw new Error('vault_path not set in sources.yaml');
    const diff = diffVault(registry.vaultPath, registry);
    console.log(JSON.stringify(diff, null, 2));
  },

  async 'resolve-feeds'() {
    const registry = loadRegistry(join(dataDir, 'sources.yaml'));
    const cachePath = join(dataDir, 'feed-cache.json');
    const cache = loadFeedCache(cachePath);
    for (const s of registry.sources) {
      if (cache[s.id]) { console.error(`${s.id}: cached`); continue; }
      try {
        const url = await resolveFeedUrl(s);
        if (url) { cache[s.id] = url; console.error(`${s.id}: ${url}`); }
        else console.error(`${s.id}: UNRESOLVED`);
      } catch (e) { console.error(`${s.id}: ERROR ${e.message}`); }
    }
    saveFeedCache(cachePath, cache);
    console.log(JSON.stringify(cache, null, 2));
  },

  async avatars() {
    const registry = loadRegistry(join(dataDir, 'sources.yaml'));
    const manifest = await fetchAvatars(registry, dataDir, { log: console.error });
    console.log(`${Object.keys(manifest).length}/${registry.sources.length} sources have avatars`);
  },

  async transcript() {
    const url = args[0];
    if (!url) throw new Error('usage: digest transcript <youtube-url>');
    const { text, durationSec } = await fetchYouTubeTranscript(url);
    console.log(JSON.stringify({ durationSec, chars: text?.length ?? 0, text }, null, 2));
  },
};

if (!commands[cmd]) {
  console.error(`usage: digest <${Object.keys(commands).join('|')}>`);
  process.exit(1);
}
commands[cmd]().catch((err) => { console.error(err.message); process.exit(1); });
