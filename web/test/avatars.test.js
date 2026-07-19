import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractYouTubeAvatar, extractIconLink } from '../src/avatars.js';
import { renderItem, setAvatars } from '../src/render.js';

test('extractYouTubeAvatar prefers og:image, upsizes to s128', () => {
  const html = '<meta property="og:image" content="https://yt3.googleusercontent.com/abc=s900-c-k">';
  assert.equal(extractYouTubeAvatar(html), 'https://yt3.googleusercontent.com/abc=s128-c-k');
  assert.equal(extractYouTubeAvatar('<html></html>'), null);
});

test('extractIconLink picks largest declared icon, resolves relative', () => {
  const html = `
    <link rel="icon" href="/favicon.ico" sizes="16x16">
    <link rel="apple-touch-icon" href="/apple-icon.png">
    <link rel="icon" href="/icon-192.png" sizes="192x192">
    <link rel="stylesheet" href="/style.css">`;
  assert.equal(extractIconLink(html, 'https://ex.com/blog/'), 'https://ex.com/icon-192.png');
  assert.equal(extractIconLink('', 'https://ex.com'), null);
});

test('renderItem shows avatar img when in manifest, initial fallback otherwise', () => {
  const item = {
    id: 'abcdef123456', sourceId: 'yt-theo', sourceType: 'youtube', sourceName: 'Theo (t3.gg)',
    title: 'T', url: 'https://x.com', digestDate: '2026-07-11', status: 'summarized',
    summary: 'S.', keyPoints: [], topics: [], people: [], companies: [],
  };
  setAvatars({ 'yt-theo': 'yt-theo.jpg' });
  assert.ok(renderItem(item).includes('src="/assets/avatars/yt-theo.jpg"'));
  setAvatars({});
  const html = renderItem(item);
  assert.ok(html.includes('avatar-fallback'));
  assert.ok(html.includes('>T</span>'), 'initial letter');
});
