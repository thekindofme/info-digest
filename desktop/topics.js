const RULES = [
  ['agentic-coding', [['coding agent', 5], ['claude code', 5], ['codex', 4], ['cursor', 3], ['codebase', 3], ['software factory', 4], ['ai coding', 5], ['programming', 2]]],
  ['agents', [['agent', 3], ['autonomous', 3], ['multi-agent', 4], ['tool call', 2], ['long-horizon', 3], ['workflow automation', 3]]],
  ['skills-and-harnesses', [['harness', 5], ['skill', 3], ['context engineering', 5], ['loop engineering', 5], ['prompt', 2], ['memory', 3], ['context window', 3]]],
  ['evals', [['benchmark', 4], ['evaluation', 4], ['eval', 4], ['verification', 4], ['test suite', 3], ['arena', 3], ['scorecard', 3]]],
  ['model-releases', [['model release', 5], ['open-weight', 4], ['open model', 4], ['kimi k3', 5], ['gpt-5.6', 5], ['fable 5', 5], ['inkling', 5], ['grok', 4], ['glm 5', 4], ['gemini', 3]]],
  ['ai-security', [['prompt injection', 5], ['security', 4], ['privacy', 4], ['red team', 4], ['jailbreak', 5], ['deleted files', 5], ['guardrail', 3], ['safe ai', 4]]],
  ['ai-infra', [['inference', 4], ['compute', 4], ['gpu', 4], ['hardware', 4], ['token cost', 3], ['local ai', 4], ['data center', 3], ['kernel', 3], ['webassembly', 2]]],
  ['ai-business', [['funding', 4], ['startup', 3], ['roi', 4], ['enterprise', 2], ['subscription', 3], ['payments', 4], ['revenue', 3], ['small team', 3], ['solopreneur', 4], ['job market', 2]]],
  ['ai-products', [['user experience', 5], [' ux ', 4], ['product', 2], ['app', 2], ['slack', 2], ['voice agent', 3], ['feature flag', 3]]],
  ['engineering-practice', [['software engineering', 4], ['developer', 2], ['sqlite', 4], ['debug', 3], ['observability', 3], ['documentation', 3], ['typescript', 3], ['haskell', 3], ['zig', 3], ['bun', 3]]],
  ['ai-research', [['research', 3], ['neural', 4], ['training', 2], ['reinforcement learning', 4], ['attention mechanism', 4], ['scientific task', 4], ['reward hacking', 4]]],
  ['typescript', [['typescript', 5], ['javascript', 4], ['node.js', 4]]],
  ['ai-policy', [['regulation', 4], ['governance', 4], ['government', 3], ['federal', 3], ['state law', 3], ['society', 2], ['teens', 2]]],
  ['science', [['black hole', 5], ['physics', 4], ['scientific discovery', 4], ['astronomy', 4], ['lab of the future', 4]]],
  ['geopolitics', [['world order', 5], ['industrialized nations', 4], ['belt and road', 5], ['war ', 3], ['geopolit', 5], ['china', 2], ['maritime power', 5]]],
];

export function classifyTopics(item, { max = 4 } = {}) {
  const text = ` ${item.title ?? ''} ${item.oneLiner ?? ''} ${item.summary ?? ''} `.toLowerCase();
  const scored = RULES.map(([id, terms]) => ({
    id,
    score: terms.reduce((score, [term, weight]) => score + occurrences(text, term) * weight, 0),
  })).filter((x) => x.score >= 3).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const selected = scored.filter((x) => x.score >= Math.max(3, scored[0]?.score * .22)).slice(0, max).map((x) => x.id);
  return selected.length ? selected : ['engineering-practice'];
}

export function assignMissingTopics(store, { date = null, overwrite = false } = {}) {
  let changed = 0;
  for (const item of store.allItems()) {
    if (item.status !== 'summarized' || (date && item.digestDate !== date) || (!overwrite && item.topics?.length)) continue;
    item.topics = classifyTopics(item);
    store.writeItem(item); changed++;
  }
  return changed;
}

function occurrences(text, term) {
  const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = `${/^\w/.test(term.trim()) ? '\\b' : ''}${escaped}${/\w$/.test(term.trim()) ? '(?:es|s)?\\b' : ''}`;
  return text.match(new RegExp(pattern, 'g'))?.length ?? 0;
}
