#!/usr/bin/env node
/**
 * Eval runner. Grades model outputs in evals/outputs/<case-name>.json
 * against each case in evals/cases/. Deterministic grading only —
 * see EVALS.md for how outputs are produced and for the LLM-judged rubric.
 *
 * Usage: node evals/run.js            # grade all cases with outputs present
 *        node evals/run.js --require-all   # fail if any case has no output
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gradeSummarizedItem, gradeDiscoveries } from './grade.js';

const here = dirname(fileURLToPath(import.meta.url));
const casesDir = join(here, 'cases');
const outputsDir = join(here, 'outputs');
const requireAll = process.argv.includes('--require-all');

let pass = 0, fail = 0, missing = 0;

for (const file of readdirSync(casesDir).filter((f) => f.endsWith('.json')).sort()) {
  const spec = JSON.parse(readFileSync(join(casesDir, file), 'utf8'));
  const outPath = join(outputsDir, `${spec.name}.json`);
  if (!existsSync(outPath)) {
    missing++;
    console.log(`○ ${spec.name}: no output (${outPath})`);
    continue;
  }
  const output = JSON.parse(readFileSync(outPath, 'utf8'));
  let failures;
  if (spec.kind === 'summarize') {
    failures = gradeSummarizedItem(output, spec);
  } else if (spec.kind === 'discover') {
    failures = gradeDiscoveries(output.discoveries ?? [], {
      existingUrls: spec.input.existingUrls,
      today: spec.input.today,
    });
    const got = new Set((output.discoveries ?? []).map((d) => d.url));
    for (const url of spec.expect.acceptedUrls) {
      if (!got.has(url)) failures.push(`should have accepted ${url}`);
    }
    for (const url of spec.expect.rejectedUrls) {
      if (got.has(url)) failures.push(`should have rejected ${url}`);
    }
  } else {
    failures = [`unknown case kind "${spec.kind}"`];
  }

  if (failures.length) {
    fail++;
    console.log(`✗ ${spec.name}`);
    failures.forEach((m) => console.log(`    - ${m}`));
  } else {
    pass++;
    console.log(`✓ ${spec.name}`);
  }
}

console.log(`\n${pass} pass, ${fail} fail, ${missing} without output`);
if (fail || (requireAll && missing)) process.exit(1);
