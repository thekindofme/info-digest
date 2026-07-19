import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractYouTubeChannelId, extractFeedLink, resolveFeedUrl } from '../src/feeds.js';

test('extractYouTubeChannelId finds channelId in page HTML variants', () => {
  assert.equal(
    extractYouTubeChannelId('..."channelId":"UCabcdefghijklmnopqrstuv","title"...'),
    'UCabcdefghijklmnopqrstuv'
  );
  assert.equal(
    extractYouTubeChannelId('...feeds/videos.xml?channel_id=UC1234567890123456789012"...'),
    'UC1234567890123456789012'
  );
  assert.equal(extractYouTubeChannelId('<html>no id here</html>'), null);
});

test('extractFeedLink resolves relative hrefs and requires alternate rel', () => {
  const html = '<head><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head>';
  assert.equal(extractFeedLink(html, 'https://ex.com/blog/'), 'https://ex.com/feed.xml');
  assert.equal(extractFeedLink('<link rel="stylesheet" href="/a.css">', 'https://ex.com'), null);
});

test('resolveFeedUrl: explicit feed wins; youtube goes through channel-id scrape; x returns null', async () => {
  const src = { type: 'blog', url: 'https://ex.com', feed: 'https://ex.com/custom.xml' };
  assert.equal(await resolveFeedUrl(src, { fetchFn: () => { throw new Error('no fetch'); } }), 'https://ex.com/custom.xml');

  const yt = { type: 'youtube', url: 'https://www.youtube.com/@x' };
  const fetchFn = async () => ({ ok: true, text: async () => '"channelId":"UCabcdefghijklmnopqrstuv"' });
  assert.equal(
    await resolveFeedUrl(yt, { fetchFn }),
    'https://www.youtube.com/feeds/videos.xml?channel_id=UCabcdefghijklmnopqrstuv'
  );

  assert.equal(await resolveFeedUrl({ type: 'x', url: 'https://x.com/a' }, {}), null);
});
