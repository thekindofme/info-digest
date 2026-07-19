import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const PROMPT = `Read every item in the attached JSON and return ONLY a valid JSON array, without Markdown.
For each item return: id; classification (substantive, thin, or promotional); oneLiner; summary; keyPoints; whyItMatters.
The oneLiner must be one newly written sentence of at most 160 characters stating the whole item's bottom line—not an excerpt or teaser.
The summary must be 2–4 newly written sentences explaining the central argument, its reasoning or evidence, and its most important qualification. Do not narrate the source's structure.
keyPoints must contain 2–4 distinct synthesized claims, not copied adjacent sentences. whyItMatters must be one concrete sentence.
Remove transcript filler and never copy source sentences verbatim. For thin or promotional items, plainly state what they ask or announce instead of inventing an argument.`;

export async function summarizeItemsWithOpenCode(records, { model = process.env.INFO_DIGEST_OPENCODE_MODEL ?? 'opencode/big-pickle', batchSize = 6, run = runOpenCode, log = () => {} } = {}) {
  const results = new Map();
  for (let index = 0; index < records.length; index += batchSize) {
    const batch = records.slice(index, index + batchSize).map(({ item, text }) => ({ id: item.id, type: item.sourceType, title: item.title, sourceText: String(text).slice(0, 16_000) }));
    try {
      const value = await run(batch, { model });
      for (const summary of validateResponse(value, batch)) results.set(summary.id, summary);
    } catch (error) { log(`OpenCode summary batch failed: ${error.message}`); }
  }
  return results;
}

export async function runOpenCode(batch, { model }) {
  const directory = mkdtempSync(join(tmpdir(), 'info-digest-opencode-'));
  const input = join(directory, 'items.json');
  writeFileSync(input, JSON.stringify(batch));
  const binary = ['/opt/homebrew/bin/opencode', '/usr/local/bin/opencode'].find(existsSync) ?? 'opencode';
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    const output = await spawnOutput(binary, ['run', PROMPT, '--pure', '--model', model, '--format', 'json', `--file=${input}`]);
    const text = output.split('\n').filter(Boolean).map((line) => JSON.parse(line)).filter((event) => event.type === 'text').map((event) => event.part?.text ?? '').join('').replace(/^```json\s*|\s*```$/g, '').trim();
    try { return JSON.parse(text); }
    catch (error) { lastError = new Error(`invalid OpenCode JSON: ${error.message}; text=${text.slice(-300)}; events=${output.slice(-500)}`); }
  }
  throw lastError;
}

function validateResponse(value, batch) {
  if (!Array.isArray(value)) throw new Error('OpenCode returned non-array JSON');
  const ids = new Set(batch.map((item) => item.id));
  return value.filter((item) => ids.has(item?.id) && item.oneLiner && item.summary && Array.isArray(item.keyPoints)).map((item) => ({
    id: item.id,
    contentClass: ['substantive', 'thin', 'promotional'].includes(item.classification) ? item.classification : 'substantive',
    oneLiner: clip(item.oneLiner, 160), summary: clip(item.summary, 1400),
    keyPoints: item.keyPoints.slice(0, 4).map((point) => clip(point, 300)),
    whyItMatters: clip(item.whyItMatters || 'Worth knowing from a source you follow.', 300),
    takeawayVersion: 3, summaryMethod: 'opencode-semantic',
  }));
}

function spawnOutput(binary, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH ?? ''}` } });
    let stdout = '', stderr = '';
    child.stdout.on('data', (data) => { stdout += data; }); child.stderr.on('data', (data) => { stderr += data; });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(stdout) : reject(new Error(`opencode exited ${code}: ${stderr.slice(-500)}`)));
  });
}
function clip(value, max) { const text = String(value).replace(/\s+/g, ' ').trim(); return text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, '').trim()}…`; }
