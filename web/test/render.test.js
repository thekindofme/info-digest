import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, fmtDuration, firstSentences, fmtDisplay, fmtShort, renderItem } from '../src/render.js';

test('esc', () => {
  assert.equal(esc('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  assert.equal(esc(null), '');
});

test('fmtDuration', () => {
  assert.equal(fmtDuration(4520), '1h 15m');
  assert.equal(fmtDuration(300), '5m');
  assert.equal(fmtDuration(null), null);
});

test('date formats are UTC-stable', () => {
  assert.equal(fmtDisplay('2026-07-11'), 'Saturday, July 11');
  assert.equal(fmtDisplay('2025-01-01', { withYear: true }), 'Wednesday, January 1, 2025');
  assert.equal(fmtShort('2026-07-11'), 'Jul 11');
});

test('firstSentences cuts at sentence boundary', () => {
  const s = 'First sentence here. Second sentence is longer and should be cut away entirely.';
  const out = firstSentences(s, 40);
  assert.equal(out, 'First sentence here.');
  assert.equal(firstSentences('short', 40), 'short');
  const noStop = firstSentences('word '.repeat(30).trim(), 40);
  assert.ok(noStop.endsWith('…') && noStop.length <= 41);
});

test('renderItem omits empty segments, uses type verb, urls escaped', () => {
  const html = renderItem({
    id: 'abcdef123456', sourceType: 'podcast', sourceName: 'Pod', title: 'T',
    url: 'https://x.com/?a=1&b=2', digestDate: '2026-07-11', status: 'summarized',
    oneLiner: 'The crux line.', summary: 'Sum.', keyPoints: [], whyItMatters: '', topics: [], people: [], companies: [],
  });
  assert.ok(html.includes('The crux line.'), 'oneLiner is the collapsed preview');
  assert.ok(html.includes('Listen ↗'));
  assert.ok(html.includes('https://x.com/?a=1&amp;b=2'));
  assert.ok(!html.includes('why-label'), 'empty why omitted');
  assert.ok(!html.includes('key-points'), 'empty keypoints omitted');
  assert.ok(!html.includes('class="chips"'), 'empty chips omitted');
  assert.ok(html.includes('id="i-abcdef12"'));
  assert.ok(html.includes('data-id="abcdef123456"'));
  assert.ok(html.includes('class="item unread"'));
  assert.ok(html.includes('class="favorite-btn"'));
});
