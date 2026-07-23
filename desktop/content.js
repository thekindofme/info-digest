import { fetchYouTubeTranscript } from '../web/src/transcript.js';
import { decodeHtmlEntities } from '../web/src/text.js';

const STOP = new Set('a an and are as at be been but by for from has have how in into is it its of on or that the their this to was were what when where which who why will with you your'.split(' '));

export async function enrichPending(store, { fetchFn = fetch, transcriptFn = fetchYouTubeTranscript, semanticFn, log = () => {}, concurrency = 3 } = {}) {
  const items = store.pendingItems();
  const extracted = [];
  const feedFallbacks = [];
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const item = items[cursor++];
      try {
        const text = item.sourceType === 'youtube'
          ? (await transcriptFn(item.url)).text
          : await fetchArticleText(item.url, { fetchFn });
        if (!text || text.length < 180) throw new Error('source text unavailable');
        extracted.push({ item, text, contentKind: item.sourceType === 'youtube' ? 'transcript' : 'article' });
      } catch (error) {
        item.contentError = error.message;
        store.writeItem(item);
        feedFallbacks.push({
          item,
          text: `Publisher feed metadata only. Title: ${item.title}. Description: ${cleanText(item.description) || 'No description was provided.'}`,
          contentKind: 'feed-fallback',
        });
        log(`${item.sourceId}: content extraction failed: ${error.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  const records = [...extracted, ...feedFallbacks];
  const recordsById = new Map(records.map((record) => [record.item.id, record]));
  const persisted = new Set();
  function persistSemantic(summary) {
    const record = recordsById.get(summary?.id);
    if (!record) throw new Error(`semantic summary returned unknown item id: ${summary?.id}`);
    Object.assign(record.item, summary, {
      status: 'summarized', contentFetchedAt: new Date().toISOString(),
      contentKind: record.contentKind,
    });
    delete record.item.semanticRetryPending;
    record.item.topics ??= []; record.item.people ??= []; record.item.companies ??= [];
    store.writeItem(record.item);
    persisted.add(record.item.id);
  }
  const semantic = semanticFn ? await semanticFn(records, { onSummary: persistSemantic }) : new Map();
  for (const record of records) {
    if (persisted.has(record.item.id)) continue;
    const generated = semantic.get(record.item.id);
    if (!generated && record.contentKind === 'feed-fallback') continue;
    if (generated) persistSemantic({ id: record.item.id, ...generated });
    else {
      Object.assign(record.item, summarizeText(record.text, record.item.title), {
        status: 'summarized', contentFetchedAt: new Date().toISOString(),
        contentKind: record.contentKind, summaryMethod: 'deterministic-fallback',
        semanticRetryPending: true,
      });
      record.item.topics ??= []; record.item.people ??= []; record.item.companies ??= [];
      store.writeItem(record.item);
    }
  }
  return { attempted: items.length, enriched: extracted.length, semantic: semantic.size };
}

export async function fetchArticleText(url, { fetchFn = fetch, timeoutMs = 25_000 } = {}) {
  const response = await fetchFn(url, { headers: { 'user-agent': 'Mozilla/5.0 InfoDigest/1.0' }, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`article HTTP ${response.status}`);
  return extractArticleText(await response.text());
}

export function extractArticleText(html) {
  const source = String(html);
  for (const match of source.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const value = JSON.parse(match[1]);
      const nodes = Array.isArray(value) ? value : value['@graph'] ?? [value];
      const body = nodes.find((node) => node?.articleBody)?.articleBody;
      if (body?.length > 180) return cleanText(body);
    } catch { /* malformed publisher JSON-LD */ }
  }
  const region = source.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]
    ?? source.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]
    ?? source;
  const cleaned = region
    .replace(/<(script|style|svg|nav|header|footer|form|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return cleanText(cleaned);
}

export function summarizeText(text, title = '') {
  const clean = cleanText(text).slice(0, 80_000);
  const protectedText = clean.replace(/(\d)\.(\d)/g, '$1∯$2');
  const sentences = protectedText.match(/[^.!?\n]+(?:[.!?]+|$)/g)?.map((s) => s.replaceAll('∯', '.').trim()).filter((s) => s.length >= 35 && s.length <= 600) ?? [];
  if (!sentences.length) return fallback(clean);
  const terms = title.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter((w) => !STOP.has(w)) ?? [];
  const ranked = sentences.map((sentence, index) => {
    const lower = sentence.toLowerCase();
    const overlap = terms.filter((term) => lower.includes(term)).length;
    const boilerplate = /^(hello|hi[,! ]|my name|welcome|today i(?:'m| am)|today we)|subscribe|go back to blog|audio playback|current time:/i.test(sentence) ? 7 : 0;
    const substance = /\b(argues?|shows?|found|launched|released|result|because|means|requires?|needs?|claim|improved|reduced|increased)\b/i.test(sentence) ? 2 : 0;
    return { sentence, index, score: overlap * 5 + (index < 8 ? 3 - index * .25 : 0) + (/\d/.test(sentence) ? 1 : 0) + substance - boilerplate };
  }).sort((a, b) => b.score - a.score || a.index - b.index);
  const selected = ranked.slice(0, Math.min(4, ranked.length)).sort((a, b) => a.index - b.index).map((x) => x.sentence);
  const oneLiner = synthesizeTakeaway(ranked, title);
  return {
    oneLiner,
    takeawayVersion: 2,
    summary: clip(selected.join(' '), 1400),
    keyPoints: ranked.slice(0, 3).map((x) => clip(x.sentence, 300)),
    whyItMatters: clip(`Worth tracking because it directly develops the central claim in “${title}”.`, 300),
  };
}

function fallback(text) {
  const clipped = clip(text, 1400);
  return { oneLiner: synthesizeTakeaway([{ sentence: text, score: 0, index: 0 }]), takeawayVersion: 2, summary: clipped, keyPoints: [clip(text, 300)], whyItMatters: 'New substantive content from a source you follow.' };
}
export function synthesizeTakeaway(ranked, title = '') {
  const usable = ranked.filter(({ sentence }) => sentence && !/^(this (article|post|video)|in this|the author|the speaker)\b/i.test(sentence));
  const claim = usable[0]?.sentence ?? title;
  const support = usable.slice(1).find(({ sentence }) => /\b(because|means|result|but|however|cost|risk|improv|reduc|increas|benchmark|evidence|therefore|so that|while)\b/i.test(sentence))?.sentence
    ?? usable[1]?.sentence;
  const first = takeawayClause(claim);
  if (!support) return clip(first || title, 160);
  const second = takeawayClause(support);
  if (!second || first.toLowerCase().includes(second.toLowerCase())) return clip(first || title, 160);
  return clip(`${first} — ${second.charAt(0).toLowerCase()}${second.slice(1)}`, 160);
}
function takeawayClause(value) {
  return cleanText(value)
    .replace(/^(according to [^,]+,|the (article|post|video|author|speaker) (argues?|says?|shows?|explains?) (that )?)/i, '')
    .replace(/[.!?]+$/, '').trim();
}
function clip(value, max) { const v = cleanText(value); if (v.length <= max) return v; return `${v.slice(0, max - 1).replace(/\s+\S*$/, '').trim()}…`; }
function cleanText(value) {
  return decodeHtmlEntities(value)
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
