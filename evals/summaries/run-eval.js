#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { runOpenCodeJson } from '../../desktop/semantic-summarizer.js';
import { ONE_LINE_PROMPT, SHORT_SUMMARY_PROMPT, promptFor } from './prompts.js';

const [input = new URL('./summary-eval-set.json', import.meta.url).pathname, output = new URL('./summary-eval-results.json', import.meta.url).pathname] = process.argv.slice(2);
const dataset = JSON.parse(readFileSync(input, 'utf8'));
const results = new Array(dataset.entries.length);
let cursor = 0;
async function worker() {
  while (cursor < dataset.entries.length) {
    const index = cursor++;
    const entry = dataset.entries[index];
    const [oneLine, short] = await Promise.all([
      generate(entry, ONE_LINE_PROMPT, 'oneLineSummary', (value) => value.length <= 160, 'The sentence exceeded 160 characters.'),
      generate(entry, SHORT_SUMMARY_PROMPT, 'shortSummary', (value) => value.length >= 350 && value.length <= 650, 'The summary must be 350–650 characters.'),
    ]);
    results[index] = { ...entry, evalOneLine: oneLine, evalShortSummary: short };
    console.log(`${results.filter(Boolean).length}/${dataset.entries.length} ${entry.title}`);
  }
}
async function generate(entry, basePrompt, field, validate, correction) {
  let prompt = promptFor(basePrompt, entry);
  for (let attempt = 0; attempt < 3; attempt++) {
    const result = await runOpenCodeJson(prompt);
    const value = String(result?.[field] ?? '').trim();
    if (result?.id === entry.id && value && validate(value)) return value;
    prompt = `${prompt}\n\nCORRECTION: Your previous response was invalid. ${correction} Return the same JSON shape with id ${JSON.stringify(entry.id)} and a compliant ${field}.`;
  }
  throw new Error(`OpenCode could not produce a compliant ${field} for ${entry.id}`);
}
await Promise.all(Array.from({ length: Math.min(3, dataset.entries.length) }, worker));
writeFileSync(output, `${JSON.stringify({ ...dataset, evaluatedAt: new Date().toISOString(), prompts: { oneLine: ONE_LINE_PROMPT, shortSummary: SHORT_SUMMARY_PROMPT }, entries: results }, null, 2)}\n`);
console.log(`Wrote ${results.length} results to ${output}`);
