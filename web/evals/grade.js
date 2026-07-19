/**
 * Deterministic grader for skill outputs (summarized item JSONs).
 * Structural + style rubric that needs no LLM. LLM-judged quality lives in EVALS.md.
 */
import { validateItem } from '../src/store.js';

const HYPE = /\b(game-?chang(er|ing)|revolutionar|mind-?blow|insane|incredible|must-?(watch|read)|🔥)\b/i;

export function gradeSummarizedItem(item, caseSpec = {}) {
  const failures = [];
  const f = (cond, msg) => { if (!cond) failures.push(msg); };

  f(validateItem(item).length === 0, `schema: ${validateItem(item).join('; ')}`);

  if (item.status === 'summarized') {
    f(!!item.oneLiner, 'missing oneLiner');
    f((item.oneLiner ?? '').length <= 160, 'oneLiner too long (>160 chars)');
    f(!/\n/.test(item.oneLiner ?? ''), 'oneLiner must be single line');
    f(!HYPE.test(item.oneLiner ?? ''), 'oneLiner contains hype language');
    const titleWords = new Set((item.title ?? '').toLowerCase().split(/\W+/).filter((w) => w.length > 3));
    const olWords = (item.oneLiner ?? '').toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const overlap = olWords.length ? olWords.filter((w) => titleWords.has(w)).length / olWords.length : 0;
    f(overlap < 0.8, 'oneLiner is mostly the title rephrased');

    const sentences = (item.summary ?? '').split(/[.!?]+\s/).filter((s) => s.trim().length > 2).length;
    f(sentences >= 2 && sentences <= 5, `summary should be 2-4 sentences (got ~${sentences})`);
    f((item.summary ?? '').length <= 700, 'summary too long (>700 chars)');
    f(!HYPE.test(item.summary ?? ''), 'summary contains hype language');
    f(!HYPE.test(item.whyItMatters ?? ''), 'whyItMatters contains hype language');

    const kp = item.keyPoints ?? [];
    f(kp.length >= 2 && kp.length <= 5, `keyPoints should be 2-5 (got ${kp.length})`);
    f(kp.every((k) => k.length >= 10 && k.length <= 250), 'each keyPoint should be 10-250 chars');

    f((item.whyItMatters ?? '').length <= 200, 'whyItMatters should be one line (<=200 chars)');
    f(!/\n/.test(item.whyItMatters ?? ''), 'whyItMatters must be single line');

    const topics = item.topics ?? [];
    f(topics.length >= 1 && topics.length <= 4, `topics should be 1-4 (got ${topics.length})`);
    f(topics.every((t) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(t)), 'topics must be kebab-case');

    f(!/^(this video|this podcast|in this episode|the speaker)/i.test(item.summary ?? ''),
      'summary should lead with content, not medium boilerplate');
  }
  if (item.status === 'skipped') {
    f(!!item.skipReason, 'skipped item needs skipReason');
  }

  for (const [key, expected] of Object.entries(caseSpec.expect ?? {})) {
    if (key === 'peopleIncludes') expected.forEach((p) => f((item.people ?? []).includes(p), `people must include "${p}"`));
    else if (key === 'companiesIncludes') expected.forEach((c) => f((item.companies ?? []).includes(c), `companies must include "${c}"`));
    else if (key === 'status') f(item.status === expected, `status should be "${expected}" (got "${item.status}")`);
    else if (key === 'summaryMentionsAny') f(expected.some((w) => (item.summary ?? '').toLowerCase().includes(w.toLowerCase())), `summary should mention one of: ${expected.join(', ')}`);
  }
  return failures;
}

/** Entity-sweep discovery grading: dedup + shape rules from the skill. */
export function gradeDiscoveries(discoveries, { existingUrls = [], today }) {
  const failures = [];
  const seen = new Set(existingUrls.map((u) => u.toLowerCase()));
  for (const d of discoveries) {
    if (seen.has((d.url ?? '').toLowerCase())) failures.push(`duplicate of tracked item: ${d.url}`);
    if (d.discoveredVia !== 'entity-search') failures.push(`${d.url}: discoveredVia must be entity-search`);
    if (d.digestDate !== today) failures.push(`${d.url}: digestDate must be ${today}`);
    if (!(d.people?.length || d.companies?.length)) failures.push(`${d.url}: must credit the tracked entity`);
    if (!/^https?:\/\//.test(d.url ?? '')) failures.push(`bad url: ${d.url}`);
  }
  return failures;
}
