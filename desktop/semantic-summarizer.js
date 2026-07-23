import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';

const PROMPT = `Read every item in the input JSON below and return ONLY a valid JSON array, without Markdown. Do not call tools or create files; answer directly.
Return exactly one object for every input id, even when two inputs are similar. For each item return: id; classification (substantive, thin, or promotional); oneLiner; summary; keyPoints; whyItMatters.
The oneLiner must be one newly written sentence of at most 160 characters stating the whole item's bottom line—not an excerpt or teaser.
The summary must be 2–4 newly written sentences explaining the central argument, its reasoning or evidence, and its most important qualification. Do not narrate the source's structure.
keyPoints must contain 2–4 distinct synthesized claims, not copied adjacent sentences. whyItMatters must be one concrete sentence.
Remove transcript filler and never copy source sentences verbatim. For thin or promotional items, plainly state what they ask or announce instead of inventing an argument.`;

export async function summarizeItemsWithOpenCode(records, { model = process.env.INFO_DIGEST_OPENCODE_MODEL ?? 'opencode/big-pickle', batchSize = 1, concurrency = 3, run = runOpenCode, log = () => {}, onSummary } = {}) {
  const results = new Map();
  const batches = [];
  for (let index = 0; index < records.length; index += batchSize) batches.push(records.slice(index, index + batchSize).map(({ item, text }) => ({ id: item.id, type: item.sourceType, title: item.title, sourceText: String(text).slice(0, 8_000) })));
  let cursor = 0, completed = 0;
  async function worker() {
    while (cursor < batches.length) {
      const batch = batches[cursor++];
      let summaries;
      try {
        const value = await run(batch, { model });
        summaries = validateResponse(value, batch);
      } catch (error) { log(`OpenCode summary batch failed: ${error.message}`); }
      for (const summary of summaries ?? []) {
        results.set(summary.id, summary);
        await onSummary?.(summary);
      }
      completed++;
      if (completed === batches.length || completed % 5 === 0) log(`OpenCode summaries: ${completed}/${batches.length} completed`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, batches.length) }, worker));
  return results;
}

export async function runOpenCode(batch, { model }) {
  const binary = ['/opt/homebrew/bin/opencode', '/usr/local/bin/opencode'].find(existsSync) ?? 'opencode';
  const message = `${PROMPT}\n\nINPUT JSON:\n${JSON.stringify(batch)}`;
  return runOpenCodeJson(message, { model, binary });
}

export async function runOpenCodeJson(message, { model = process.env.INFO_DIGEST_OPENCODE_MODEL ?? 'opencode/big-pickle', binary = ['/opt/homebrew/bin/opencode', '/usr/local/bin/opencode'].find(existsSync) ?? 'opencode', timeoutMs = Number(process.env.INFO_DIGEST_OPENCODE_TIMEOUT_MS ?? 120_000) } = {}) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    const output = await spawnOutput(binary, ['run', message, '--pure', '--model', model, '--format', 'json'], { timeoutMs });
    const text = output.split('\n').filter(Boolean).map((line) => JSON.parse(line)).filter((event) => event.type === 'text').map((event) => event.part?.text ?? '').join('').replace(/^```json\s*|\s*```$/g, '').trim();
    try { return JSON.parse(text); }
    catch (error) { lastError = new Error(`invalid OpenCode JSON: ${error.message}; text=${text.slice(-300)}; events=${output.slice(-500)}`); }
  }
  throw lastError;
}

function validateResponse(value, batch) {
  if (!Array.isArray(value)) throw new Error('OpenCode returned non-array JSON');
  const ids = new Set(batch.map((item) => item.id));
  const valid = value.filter((item) => ids.has(item?.id) && item.oneLiner && item.summary && Array.isArray(item.keyPoints));
  if (new Set(valid.map((item) => item.id)).size !== ids.size) throw new Error('OpenCode omitted one or more input ids');
  return valid.map((item) => ({
    id: item.id,
    contentClass: ['substantive', 'thin', 'promotional'].includes(item.classification) ? item.classification : 'substantive',
    oneLiner: clip(item.oneLiner, 160), summary: clip(item.summary, 1400),
    keyPoints: item.keyPoints.slice(0, 4).map((point) => clip(point, 300)),
    whyItMatters: clip(item.whyItMatters || 'Worth knowing from a source you follow.', 300),
    takeawayVersion: 3, summaryMethod: 'opencode-semantic',
  }));
}

export function spawnOutput(binary, args, { timeoutMs = 120_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH ?? ''}` } });
    let stdout = '', stderr = '';
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      callback(value);
    };
    const timeout = setTimeout(() => {
      try {
        if (process.platform === 'win32') child.kill('SIGKILL');
        else process.kill(-child.pid, 'SIGKILL');
      } catch { child.kill('SIGKILL'); }
      finish(reject, new Error(`OpenCode timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    timeout.unref();
    child.stdout.on('data', (data) => { stdout += data; }); child.stderr.on('data', (data) => { stderr += data; });
    child.on('error', (error) => finish(reject, error));
    child.on('close', (code) => code === 0 ? finish(resolve, stdout) : finish(reject, new Error(`opencode exited ${code}: ${stderr.slice(-500)}`)));
  });
}
function clip(value, max) { const text = String(value).replace(/\s+/g, ' ').trim(); return text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, '').trim()}…`; }
