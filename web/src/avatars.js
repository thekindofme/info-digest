import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) info-digest/0.1';

/**
 * Fetch avatars for sources into <dataDir>/avatars/ and maintain manifest.json
 * ({ sourceId: filename }). Idempotent: skips sources already in the manifest.
 * YouTube -> channel avatar from page metadata; blog/podcast -> site icon.
 */
export async function fetchAvatars(registry, dataDir, { fetchFn = fetch, log = () => {} } = {}) {
  const dir = join(dataDir, 'avatars');
  mkdirSync(dir, { recursive: true });
  const manifestPath = join(dir, 'manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};

  for (const source of registry.sources) {
    if (manifest[source.id]) continue;
    try {
      const imgUrl = source.type === 'youtube'
        ? await findYouTubeAvatar(source.url, fetchFn)
        : await findSiteIcon(source.url, fetchFn);
      if (!imgUrl) { log(`${source.id}: no avatar found`); continue; }
      const res = await fetchFn(imgUrl, { headers: { 'user-agent': UA } });
      if (!res.ok) throw new Error(`avatar HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 100) throw new Error('avatar too small, likely error page');
      const ext = extFor(res.headers.get('content-type') ?? '', imgUrl);
      const file = `${source.id}.${ext}`;
      writeFileSync(join(dir, file), buf);
      manifest[source.id] = file;
      log(`${source.id}: ${file} (${buf.length}b from ${imgUrl})`);
    } catch (err) {
      log(`${source.id}: ERROR ${err.message}`);
    }
  }
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

async function findYouTubeAvatar(channelUrl, fetchFn) {
  const res = await fetchFn(channelUrl, { headers: { 'user-agent': UA, 'accept-language': 'en' } });
  if (!res.ok) return null;
  return extractYouTubeAvatar(await res.text());
}

/** Pure: avatar URL from a YouTube channel page (og:image is the channel avatar). */
export function extractYouTubeAvatar(html) {
  const og = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  if (og) return og.replace(/=s\d+/, '=s128'); // request 128px variant
  const thumb = html.match(/"avatar":\{"thumbnails":\[\{"url":"([^"]+)"/)?.[1];
  return thumb ? thumb.replace(/=s\d+/, '=s128') : null;
}

async function findSiteIcon(siteUrl, fetchFn) {
  let html = '';
  try {
    const res = await fetchFn(siteUrl, { headers: { 'user-agent': UA } });
    if (res.ok) html = await res.text();
  } catch { /* fall through */ }
  const fromLink = extractIconLink(html, siteUrl);
  if (fromLink) return fromLink;
  // Fallback chain: conventional favicon path, then Google's favicon service (fetch-once, self-hosted after).
  const origin = new URL(siteUrl).origin;
  try {
    const res = await fetchFn(`${origin}/favicon.ico`, { headers: { 'user-agent': UA } });
    if (res.ok && (res.headers.get('content-type') ?? '').startsWith('image')) return `${origin}/favicon.ico`;
  } catch { /* fall through */ }
  return `https://www.google.com/s2/favicons?domain=${new URL(siteUrl).hostname}&sz=128`;
}

/** Pure: best <link rel=icon> from page HTML, largest declared size wins. */
export function extractIconLink(html, baseUrl) {
  const links = String(html).match(/<link\b[^>]*>/gi) ?? [];
  let best = null, bestSize = -1;
  for (const tag of links) {
    const rel = tag.match(/rel=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    if (!/(^|\s)(icon|apple-touch-icon|shortcut icon)(\s|$)/.test(rel)) continue;
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href || href.startsWith('data:')) continue;
    const size = Number(tag.match(/sizes=["'](\d+)/i)?.[1] ?? (rel.includes('apple') ? 120 : 16));
    if (size > bestSize) {
      try { best = new URL(href, baseUrl).toString(); bestSize = size; } catch { /* skip */ }
    }
  }
  return best;
}

function extFor(contentType, url) {
  if (contentType.includes('png')) return 'png';
  if (contentType.includes('jpeg') || contentType.includes('jpg')) return 'jpg';
  if (contentType.includes('svg')) return 'svg';
  if (contentType.includes('webp')) return 'webp';
  if (contentType.includes('gif')) return 'gif';
  if (contentType.includes('icon') || url.endsWith('.ico')) return 'ico';
  const m = url.match(/\.(png|jpe?g|svg|webp|gif|ico)(\?|$)/i);
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'png';
}
