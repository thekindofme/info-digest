import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const UA = 'info-digest/0.1 (+personal feed reader)';

/**
 * Resolve the feed URL for a source. Deterministic given network responses.
 * - youtube: page scrape for channelId -> videos.xml feed
 * - blog/podcast: explicit `feed:` wins; else <link rel="alternate"> discovery; else common paths
 * Returns feed URL string or null.
 */
export async function resolveFeedUrl(source, { fetchFn = fetch } = {}) {
  if (source.feed) return source.feed;
  if (source.type === 'youtube') {
    const channelId = await resolveYouTubeChannelId(source.url, fetchFn);
    return channelId ? `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}` : null;
  }
  if (source.type === 'x') return null; // no free feed; entity-search only
  return discoverFeed(source.url, fetchFn);
}

export async function resolveYouTubeChannelId(channelUrl, fetchFn = fetch) {
  const res = await fetchFn(channelUrl, { headers: { 'user-agent': UA, 'accept-language': 'en' } });
  if (!res.ok) return null;
  const html = await res.text();
  return extractYouTubeChannelId(html);
}

/** Pure: pull the page's own channelId out of a YouTube channel page's HTML.
 * Order matters: externalId and the canonical link always refer to THIS channel,
 * while the first "channelId" occurrence can belong to a featured/related channel. */
export function extractYouTubeChannelId(html) {
  const m =
    html.match(/"externalId":"(UC[\w-]{22})"/) ??
    html.match(/rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) ??
    html.match(/channel_id=(UC[\w-]{22})/) ??
    html.match(/"channelId":"(UC[\w-]{22})"/);
  return m ? m[1] : null;
}

async function discoverFeed(siteUrl, fetchFn) {
  const base = siteUrl.replace(/\/+$/, '');
  let html = '';
  try {
    const res = await fetchFn(siteUrl, { headers: { 'user-agent': UA } });
    if (res.ok) html = await res.text();
  } catch { /* fall through to common paths */ }

  const fromLink = extractFeedLink(html, siteUrl);
  if (fromLink) return fromLink;

  for (const path of ['/feed', '/rss', '/atom.xml', '/rss.xml', '/feed.xml', '/index.xml']) {
    const candidate = base + path;
    try {
      const res = await fetchFn(candidate, { headers: { 'user-agent': UA } });
      if (res.ok) {
        const body = await res.text();
        if (/<(rss|feed|rdf:RDF)[\s>]/.test(body)) return candidate;
      }
    } catch { /* try next */ }
  }
  return null;
}

/** Pure: find <link rel="alternate" type="application/rss+xml|atom+xml"> href, resolved absolute. */
export function extractFeedLink(html, baseUrl) {
  const linkTags = String(html).match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    if (!/rel=["']?alternate["']?/i.test(tag)) continue;
    if (!/application\/(rss|atom)\+xml/i.test(tag)) continue;
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if (href) {
      try { return new URL(href, baseUrl).toString(); } catch { /* skip */ }
    }
  }
  return null;
}

/** Feed-URL cache keyed by source id, so handle->channelId scrapes happen once. */
export function loadFeedCache(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}
export function saveFeedCache(path, cache) {
  writeFileSync(path, JSON.stringify(cache, null, 2) + '\n');
}
