import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Store, itemId, canonicalUrl, validateItem } from '../src/store.js';

test('canonicalUrl strips tracking params, hash, trailing slash', () => {
  assert.equal(
    canonicalUrl('https://ex.com/a/?utm_source=rss&utm_medium=feed&x=1#frag'),
    'https://ex.com/a/?x=1'.replace('/a/?', '/a?')
  );
  assert.equal(canonicalUrl('https://ex.com/'), 'https://ex.com/');
  assert.equal(canonicalUrl('https://youtu.be/abc?si=track'), 'https://youtu.be/abc');
  assert.equal(canonicalUrl('not a url'), 'not a url');
});

test('itemId stable across tracking-param variants', () => {
  assert.equal(itemId('https://ex.com/a?utm_source=x'), itemId('https://ex.com/a'));
  assert.equal(itemId('https://ex.com/a').length, 12);
});

test('validateItem catches missing fields and bad status', () => {
  const base = {
    id: 'abc', sourceId: 's', sourceType: 'blog', title: 't',
    url: 'https://x.com', digestDate: '2026-07-11', status: 'pending',
  };
  assert.deepEqual(validateItem(base), []);
  assert.ok(validateItem({ ...base, status: 'weird' }).length);
  assert.ok(validateItem({ ...base, digestDate: 'July 11' }).length);
  assert.ok(validateItem({ ...base, status: 'summarized' }).length, 'summarized requires summary fields');
  assert.deepEqual(validateItem({
    ...base, status: 'summarized', oneLiner: 'crux', summary: 's', keyPoints: ['k'], whyItMatters: 'w', topics: [],
  }), []);
  assert.ok(validateItem({
    ...base, status: 'summarized', summary: 's', keyPoints: ['k'], whyItMatters: 'w', topics: [],
  }).some((e) => e.includes('oneLiner')), 'summarized requires oneLiner');
});

test('Store roundtrip: write, read, pending filter, hasItem', () => {
  const dir = mkdtempSync(join(tmpdir(), 'digest-test-'));
  try {
    const store = new Store(dir);
    const item = {
      id: 'aaaaaaaaaaaa', sourceId: 's1', sourceType: 'blog', sourceName: 'S1',
      title: 'Hello', url: 'https://ex.com/hello', digestDate: '2026-07-11', status: 'pending',
    };
    store.writeItem(item);
    assert.equal(store.allItems().length, 1);
    assert.equal(store.pendingItems().length, 1);
    assert.ok(store.hasItem('aaaaaaaaaaaa'));
    assert.ok(!store.hasItem('bbbbbbbbbbbb'));

    store.writeItem({ ...item, status: 'summarized', oneLiner: 'crux', summary: 's', keyPoints: ['k'], whyItMatters: 'w', topics: ['t'] });
    assert.equal(store.pendingItems().length, 0);
    assert.equal(store.allItems().length, 1, 'same id overwrites');

    assert.throws(() => store.writeItem({ ...item, id: 'x', title: null }));

    store.writeBrief({ date: '2026-07-11', text: 'Morning.', audioFile: '2026-07-11.mp3' });
    assert.equal(store.allBriefs()[0].text, 'Morning.');
    assert.throws(() => store.writeBrief({ date: 'nope', text: 'x' }));

    const state = store.loadState();
    state.seen.s1 = ['g1'];
    store.saveState(state);
    assert.deepEqual(store.loadState().seen.s1, ['g1']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
