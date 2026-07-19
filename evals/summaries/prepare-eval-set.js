#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Store } from '../../web/src/store.js';
import { fetchArticleText } from '../../desktop/content.js';
import { fetchYouTubeTranscript } from '../../web/src/transcript.js';

const SELECTED_IDS = [
  'f2aca3c59c5e', 'b1619a08a4e2', 'b3dd400e1f5f', '208f9ca266b3', '4be65c125243', '3eba1aa3e463', '8de9d8365c26',
  '5f3d53932c98', '4934c442b10c', '8fc6f843647d', '3445c79133fb', '64455b345f92', '3bc764200d0e', '72a64aa48de6',
  'f2e3600f0584', 'dbf294f9597c', '9d2bfd59f04f', '0473021d24db', '2bec0ee4231c', 'bd6a20bf87d5',
];

const [contentRoot, output = new URL('./summary-eval-set.json', import.meta.url).pathname] = process.argv.slice(2);
if (!contentRoot) throw new Error('usage: node evals/summaries/prepare-eval-set.js <content-root> [output.json]');
const store = new Store(join(contentRoot, 'data'));
const items = new Map(store.allItems().map((item) => [item.id, item]));
const entries = [];
for (const id of SELECTED_IDS) {
  const item = items.get(id);
  if (!item) throw new Error(`missing selected item ${id}`);
  let sourceText;
  let evidenceKind;
  try {
    sourceText = item.sourceType === 'youtube' ? (await fetchYouTubeTranscript(item.url)).text : await fetchArticleText(item.url);
    evidenceKind = item.sourceType === 'youtube' ? 'transcript' : 'article';
  } catch (error) {
    sourceText = `Publisher feed metadata only. Title: ${item.title}. Description: ${item.description || 'No description was provided.'}`;
    evidenceKind = 'feed-metadata';
    console.error(`${id}: using feed metadata (${error.message})`);
  }
  entries.push({
    id: item.id, digestDate: item.digestDate, sourceType: item.sourceType, sourceName: item.sourceName,
    title: item.title, url: item.url, evidenceKind, sourceText: String(sourceText).slice(0, 8_000),
    productionOneLine: item.oneLiner ?? '', productionShortSummary: item.summary ?? '',
  });
  console.log(`${entries.length}/20 ${item.digestDate} ${item.sourceType} ${item.title}`);
}
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify({ version: 1, createdAt: new Date().toISOString(), selection: 'Curated for date, format, source, length, and subject diversity.', entries }, null, 2)}\n`);
console.log(`Wrote ${entries.length} entries to ${output}`);
