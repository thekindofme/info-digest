import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { validateRegistry } from '../src/registry.js';
import { vttToText } from '../src/transcript.js';
import { extractUrls, isTrackableSourceUrl, diffVault } from '../src/vault-sync.js';
import { slugify } from '../src/slug.js';

test('validateRegistry rejects dupes and bad types', () => {
  assert.throws(() => validateRegistry({
    sources: [
      { id: 'a', type: 'youtube', name: 'A', url: 'https://a.com' },
      { id: 'a', type: 'blog', name: 'B', url: 'https://b.com' },
    ],
  }), /duplicate id/);
  assert.throws(() => validateRegistry({
    sources: [{ id: 'a', type: 'tiktok', name: 'A', url: 'https://a.com' }],
  }), /bad type/);
  const ok = validateRegistry({
    sources: [{ id: 'a', type: 'blog', name: 'A', url: 'https://a.com' }],
    entities: [{ id: 'p', type: 'person', name: 'P' }],
  });
  assert.equal(ok.entities[0].aliases.length, 0);
});

test('vttToText dedupes repeated auto-caption lines and strips cue metadata', () => {
  const vtt = `WEBVTT
Kind: captions
Language: en

00:00:00.000 --> 00:00:02.000
hello world

00:00:02.000 --> 00:00:04.000
hello world

00:00:04.000 --> 00:00:06.000
<c>next</c> line &amp; more`;
  assert.equal(vttToText(vtt), 'hello world next line & more');
});

test('slugify', () => {
  assert.equal(slugify("Lenny's Podcast"), 'lennys-podcast');
  assert.equal(slugify('Boris Cherny'), 'boris-cherny');
  assert.equal(slugify('a16z / Crypto'), 'a16z-crypto');
  assert.equal(slugify('  '), 'unnamed');
});

test('extractUrls and isTrackableSourceUrl', () => {
  assert.deepEqual(
    extractUrls('see https://a.com/x, and (https://b.com/)'),
    ['https://a.com/x', 'https://b.com/']
  );
  assert.ok(isTrackableSourceUrl('https://www.youtube.com/@DwarkeshPatel'));
  assert.ok(isTrackableSourceUrl('https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv'));
  assert.ok(!isTrackableSourceUrl('https://www.youtube.com/watch?v=abc'), 'one-off videos not trackable');
  assert.ok(isTrackableSourceUrl('https://simonwillison.net/'));
  assert.ok(!isTrackableSourceUrl('https://simonwillison.net/2026/Jul/10/deep/post/'), 'deep paths not trackable');
  assert.ok(isTrackableSourceUrl('https://x.com/amasad'));
  assert.ok(!isTrackableSourceUrl('https://x.com/amasad/status/123'));
});

test('diffVault reports unknown urls only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'digest-vault-'));
  try {
    writeFileSync(join(dir, 'notes.md'), [
      '- https://www.youtube.com/@DwarkeshPatel',
      '- https://newsite.example/',
      '- https://www.youtube.com/watch?v=oneoff',
    ].join('\n'));
    const registry = {
      sources: [{ id: 'yt', type: 'youtube', name: 'D', url: 'https://www.youtube.com/@DwarkeshPatel', feed: null }],
      entities: [],
    };
    const diff = diffVault(dir, registry);
    assert.equal(diff.knownCount, 1);
    assert.equal(diff.newUrls.length, 1);
    assert.equal(diff.newUrls[0].url, 'https://newsite.example/');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
