import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Store } from '../src/store.js';
import { fetchAll, ageDays } from '../src/fetch.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

const ok = (body) => ({ ok: true, status: 200, text: async () => body });
const registry = {
  sources: [
    { id: 'yt-test', type: 'youtube', name: 'Test YT', url: 'https://www.youtube.com/@test', feed: 'https://yt.example/feed' },
    { id: 'pod-test', type: 'podcast', name: 'Test Pod', url: 'https://pod.example', feed: 'https://pod.example/rss' },
    { id: 'broken', type: 'blog', name: 'Broken', url: 'https://broken.example', feed: 'https://broken.example/feed' },
    { id: 'x-test', type: 'x', name: 'X acct', url: 'https://x.com/someone' },
  ],
  entities: [],
};
const fetchFn = async (url) => {
  if (url === 'https://yt.example/feed') return ok(fixture('youtube-feed.xml'));
  if (url === 'https://pod.example/rss') return ok(fixture('rss-podcast.xml'));
  if (url === 'https://broken.example/feed') return { ok: false, status: 500, text: async () => '' };
  throw new Error(`unexpected fetch ${url}`);
};

function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), 'digest-fetch-'));
  return { store: new Store(dir), dir };
}

test('fetchAll writes pending items, isolates per-source errors, skips x sources', async () => {
  const { store, dir } = tempStore();
  try {
    const report = await fetchAll(registry, store, { fetchFn, today: '2026-07-11' });
    assert.equal(report.checked, 3, 'x source not checked');
    assert.equal(report.newItems.length, 3);
    assert.equal(report.errors.length, 1);
    assert.equal(report.errors[0].sourceId, 'broken');

    const items = store.allItems();
    assert.equal(items.length, 3);
    assert.ok(items.every((i) => i.status === 'pending' && i.digestDate === '2026-07-11'));
    const pod = items.find((i) => i.sourceId === 'pod-test');
    assert.equal(pod.durationSec, 3753);
    assert.ok(!pod.url.includes('utm_source'), 'tracking params stripped');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('fetchAll is idempotent: second run adds nothing', async () => {
  const { store, dir } = tempStore();
  try {
    await fetchAll(registry, store, { fetchFn, today: '2026-07-11' });
    const second = await fetchAll(registry, store, { fetchFn, today: '2026-07-12' });
    assert.equal(second.newItems.length, 0);
    assert.equal(store.allItems().length, 3);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('fetchAll drops items older than maxAgeDays', async () => {
  const { store, dir } = tempStore();
  try {
    const report = await fetchAll(registry, store, { fetchFn, today: '2026-07-11', maxAgeDays: 1.5 });
    // youtube fixture has one item from Jul 10 (fresh) and one from Jul 8 (stale)
    const ytItems = report.newItems.filter((i) => i.sourceId === 'yt-test');
    assert.equal(ytItems.length, 1);
    assert.match(ytItems[0].title, /Boris Cherny/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('ageDays', () => {
  assert.ok(ageDays('2026-07-10T14:00:00Z', '2026-07-11') < 1.5);
  assert.ok(ageDays('2026-07-01T00:00:00Z', '2026-07-11') > 10);
});
