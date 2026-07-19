import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFeed, parseItunesDuration, stripHtml } from '../src/feedparse.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

test('parses YouTube Atom feed', () => {
  const entries = parseFeed(fixture('youtube-feed.xml'));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].guid, 'abc123XYZ_1');
  assert.equal(entries[0].title, 'Boris Cherny — How Claude Code Was Built');
  assert.equal(entries[0].url, 'https://www.youtube.com/watch?v=abc123XYZ_1');
  assert.equal(entries[0].published, '2026-07-10T14:00:00.000Z');
  assert.match(entries[0].description, /origins of Claude Code & what comes next/);
});

test('parses RSS podcast feed with itunes duration, strips HTML, skips linkless items', () => {
  const entries = parseFeed(fixture('rss-podcast.xml'));
  assert.equal(entries.length, 1);
  const e = entries[0];
  assert.equal(e.guid, 'latent-space-ep-99');
  assert.equal(e.durationSec, 3753);
  assert.equal(e.description, 'We talk about agents & evals with a special guest.');
  assert.match(e.url, /latent\.space\/p\/agent-stack/);
});

test('parses generic Atom blog feed', () => {
  const entries = parseFeed(fixture('atom-blog.xml'));
  assert.equal(entries.length, 1);
  assert.equal(entries[0].url, 'https://simonwillison.net/2026/Jul/10/prompt-injection/');
  assert.equal(entries[0].published, '2026-07-10T08:00:00.000Z');
});

test('throws on non-feed XML, empty feed returns []', () => {
  assert.throws(() => parseFeed('<html><body>hi</body></html>'));
  assert.deepEqual(parseFeed('<rss version="2.0"><channel><title>x</title></channel></rss>'), []);
});

test('parseItunesDuration forms', () => {
  assert.equal(parseItunesDuration('1:02:33'), 3753);
  assert.equal(parseItunesDuration('62:33'), 3753);
  assert.equal(parseItunesDuration('3753'), 3753);
  assert.equal(parseItunesDuration(null), null);
  assert.equal(parseItunesDuration('abc'), null);
});

test('stripHtml entities and tags', () => {
  assert.equal(stripHtml('<p>a &amp; b</p> <b>c</b>'), 'a & b c');
});
