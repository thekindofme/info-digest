import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  // Feeds mix namespaces; keep prefixes as-is and look up both forms.
});

const asArray = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const text = (x) => (x == null ? null : typeof x === 'object' ? (x['#text'] ?? null) : String(x));

/**
 * Parse an RSS 2.0 / Atom / YouTube feed XML string into normalized entries:
 * { guid, title, url, published (ISO|null), durationSec (number|null), description }
 * Deterministic, no network. Throws on unparseable XML; returns [] for empty feeds.
 */
export function parseFeed(xml) {
  const doc = parser.parse(xml);
  if (doc.feed) return asArray(doc.feed.entry).map(parseAtomEntry).filter(Boolean);
  const channel = doc.rss?.channel ?? doc['rdf:RDF']?.channel;
  if (doc.rss || doc['rdf:RDF']) {
    const items = asArray(doc.rss?.channel?.item ?? doc['rdf:RDF']?.item);
    return items.map(parseRssItem).filter(Boolean);
  }
  if (channel) return [];
  throw new Error('Not a recognizable RSS/Atom feed');
}

function parseAtomEntry(e) {
  const links = asArray(e.link);
  const alt = links.find((l) => l['@_rel'] === 'alternate' || !l['@_rel']);
  const url = alt?.['@_href'] ?? text(e.link) ?? null;
  const title = text(e.title);
  if (!title || !url) return null;
  const published = toIso(text(e.published) ?? text(e.updated));
  // YouTube extensions
  const media = e['media:group'];
  const durationSec = null; // YouTube feeds omit duration; filled later via yt-dlp if needed
  const description =
    text(media?.['media:description']) ?? text(e.summary) ?? text(e.content) ?? '';
  return {
    guid: text(e['yt:videoId']) ?? text(e.id) ?? url,
    title,
    url,
    published,
    durationSec,
    description: truncate(description, 2000),
  };
}

function parseRssItem(i) {
  const title = text(i.title);
  const url = text(i.link) ?? asArray(i.link).map((l) => l['@_href']).find(Boolean) ?? null;
  if (!title || !url) return null;
  const published = toIso(text(i.pubDate) ?? text(i['dc:date']));
  const durationSec = parseItunesDuration(text(i['itunes:duration']));
  const description = text(i.description) ?? text(i['content:encoded']) ?? '';
  const guidRaw = i.guid;
  const guid = text(guidRaw) ?? url;
  return { guid, title, url, published, durationSec, description: truncate(stripHtml(description), 2000) };
}

/** "1:02:33" | "3723" | "62:33" -> seconds. Null-safe. */
export function parseItunesDuration(s) {
  if (!s) return null;
  const parts = String(s).trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return null;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function toIso(s) {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function stripHtml(s) {
  return String(s)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(s, n) {
  s = String(s ?? '');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
