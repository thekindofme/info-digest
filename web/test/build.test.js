import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Store } from '../src/store.js';
import { buildSite, searchIndex } from '../src/build.js';

const registry = {
  sources: [
    { id: 'yt-test', type: 'youtube', name: 'Test YT', url: 'https://youtube.com/@t' },
    { id: 'blog-test', type: 'blog', name: 'Test Blog', url: 'https://blog.example' },
  ],
  entities: [{ id: 'person-boris', type: 'person', name: 'Boris Cherny' }],
};

function makeItem(over = {}) {
  return {
    id: 'a'.repeat(12), sourceId: 'yt-test', sourceType: 'youtube', sourceName: 'Test YT',
    title: 'How <script>alert(1)</script> Claude Code Was Built',
    url: 'https://youtube.com/watch?v=1', published: '2026-07-10T14:00:00Z', durationSec: 4520,
    digestDate: '2026-07-11', status: 'summarized',
    oneLiner: 'Claude Code started as a hackathon prototype; skills became the real product.',
    summary: 'Boris Cherny on Claude Code origins.',
    keyPoints: ['Started as a prototype', 'Skills changed everything'],
    whyItMatters: 'Direct insight into the tool you use daily.',
    topics: ['agentic-coding'], people: ['Boris Cherny'], companies: ['Anthropic'],
    discoveredVia: 'feed', fetchedAt: '2026-07-11T06:00:00Z',
    ...over,
  };
}

function setup() {
  const dataDir = mkdtempSync(join(tmpdir(), 'digest-build-data-'));
  const siteDir = mkdtempSync(join(tmpdir(), 'digest-build-site-'));
  return { store: new Store(dataDir), dataDir, siteDir };
}

test('buildSite generates all page types with escaped content', () => {
  const { store, dataDir, siteDir } = setup();
  try {
    store.writeItem(makeItem());
    store.writeItem(makeItem({ id: 'b'.repeat(12), sourceId: 'blog-test', sourceType: 'blog', sourceName: 'Test Blog', title: 'A blog post', url: 'https://blog.example/post', digestDate: '2026-06-15', topics: ['evals'], people: [], companies: [] }));
    store.writeItem(makeItem({ id: 'c'.repeat(12), status: 'pending', title: 'Unsummarized', url: 'https://youtube.com/watch?v=3', summary: undefined, keyPoints: undefined, whyItMatters: undefined, topics: undefined }));
    store.writeBrief({ date: '2026-07-11', text: 'Quiet day, one standout interview.', audioFile: '2026-07-11.mp3' });

    const stats = buildSite(registry, store, siteDir, { buildTimestamp: '2026-07-11 06:02 UTC' });
    assert.equal(stats.items, 2, 'pending items excluded');
    assert.equal(stats.days, 2);

    const today = readFileSync(join(siteDir, 'index.html'), 'utf8');
    assert.ok(today.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'XSS escaped');
    assert.ok(!today.includes('<script>alert(1)</script>'));
    assert.ok(today.includes('Quiet day, one standout interview.'));
    assert.ok(today.includes('/audio/2026-07-11.mp3'));
    assert.ok(today.includes('1h 15m'));
    assert.ok(!today.includes('Unsummarized'));

    for (const p of [
      'd/2026-07-11/index.html', 'd/2026-06-15/index.html',
      'archive/index.html', 'topics/index.html', 'topic/agentic-coding/index.html',
      'people/index.html', 'person/boris-cherny/index.html',
      'companies/index.html', 'company/anthropic/index.html',
      'sources/index.html', 'source/test-yt/index.html',
      'about/index.html', 'data/search.json', '_redirects',
    ]) assert.ok(existsSync(join(siteDir, p)), `missing ${p}`);

    const idx = JSON.parse(readFileSync(join(siteDir, 'data/search.json'), 'utf8'));
    assert.equal(idx.length, 2);
    assert.deepEqual(idx.find((i) => i.people.includes('Boris Cherny')).topics, ['agentic-coding']);

    const person = readFileSync(join(siteDir, 'person/boris-cherny/index.html'), 'utf8');
    assert.ok(person.includes('PERSON'));
    assert.ok(person.includes('1 item'));

    const prev = readFileSync(join(siteDir, 'd/2026-07-11/index.html'), 'utf8');
    assert.ok(prev.includes('/d/2026-06-15/'), 'prev-day nav present');
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
    rmSync(siteDir, { recursive: true, force: true });
  }
});

test('buildSite with empty store produces landing page', () => {
  const { store, dataDir, siteDir } = setup();
  try {
    const stats = buildSite(registry, store, siteDir, { buildTimestamp: 'x' });
    assert.equal(stats.items, 0);
    const html = readFileSync(join(siteDir, 'index.html'), 'utf8');
    assert.ok(html.includes('No digests yet'));
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
    rmSync(siteDir, { recursive: true, force: true });
  }
});

test('searchIndex caps at 365 days from newest item', () => {
  const items = [
    makeItem({ digestDate: '2026-07-11' }),
    makeItem({ id: 'd'.repeat(12), digestDate: '2024-01-01' }),
  ];
  const idx = searchIndex(items);
  assert.equal(idx.length, 1);
  assert.equal(idx[0].date, '2026-07-11');
});
