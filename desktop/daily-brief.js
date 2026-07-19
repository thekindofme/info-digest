const THEMES = [
  { id: 'agents', words: ['agent', 'harness', 'context engineering', 'loop engineering', 'skill', 'memory', 'coding workflow', 'subagent', 'software factory'], sentence: agentSentence },
  { id: 'models', words: ['kimi k3', 'gpt-5.6', 'fable 5', 'inkling', 'grok', 'glm 5', 'model release', 'open-weight', 'open model'], sentence: modelSentence },
  { id: 'economics', words: ['inference', 'compute', 'token cost', 'hardware', 'local ai', 'subscription', 'roi', 'solopreneur', 'payments', 'small team'], sentence: economicsSentence },
  { id: 'safety', words: ['security', 'safety', 'prompt injection', 'deleted files', 'red team', 'governance', 'privacy', 'feature flag', 'receipt'], sentence: safetySentence },
  { id: 'work', words: ['job market', 'hiring', 'productivity', 'workplace', 'career', 'small team'], sentence: workSentence },
];

export function generateDailyBrief(items) {
  if (!items.length) return '';
  const corpus = items.map((item) => `${item.title}. ${item.oneLiner ?? ''} ${item.summary ?? ''}`.toLowerCase());
  const ranked = THEMES.map((theme) => {
    const matching = items.filter((_item, index) => theme.words.some((word) => corpus[index].includes(word)));
    return { ...theme, items: matching, score: matching.length + new Set(matching.map((item) => item.sourceId)).size * 1.5 };
  }).filter((theme) => theme.items.length >= 2).sort((a, b) => b.score - a.score);
  const chosen = ranked.slice(0, 3);
  if (!chosen.length) return genericBrief(items);
  const sentences = chosen.map((theme, index) => theme.sentence(theme.items, index));
  return sentences.join(' ');
}

function modelSentence(items, index) {
  const names = present(items, ['Kimi K3', 'GPT-5.6', 'Fable 5', 'Inkling', 'Grok', 'GLM 5']);
  const subject = names.length ? naturalList(names.slice(0, 4)) : 'new frontier and open-weight models';
  return `${lead(index, 'Model releases were another major thread')}: ${subject} drove comparisons around open weights, benchmark performance, price, and the widening choice of credible frontier models.`;
}
function agentSentence(items, index) {
  const details = [];
  if (has(items, 'context engineering')) details.push('context engineering');
  if (has(items, 'loop')) details.push('loop design');
  if (has(items, 'harness')) details.push('cleaner harnesses');
  if (has(items, 'memory')) details.push('memory');
  if (has(items, 'feature flag') || has(items, 'receipt') || has(items, 'observability')) details.push('production controls');
  return `${lead(index, 'Agent engineering was the strongest theme')}: attention is moving from simply giving models more tools toward ${naturalList(details.slice(0, 4).length ? details.slice(0, 4) : ['reliable context', 'state', 'evaluation', 'operational discipline'])}.`;
}
function economicsSentence(items, index) {
  const local = has(items, 'local') || has(items, 'renting');
  return `${lead(index, 'The economics are becoming more concrete')}: teams are weighing token and compute costs, ${local ? 'local versus rented inference, ' : ''}and how much leverage smaller AI-native teams can actually sustain.`;
}
function safetySentence(_items, index) {
  return `${lead(index, 'Reliability and safety cut across the day')}: prompt injection, destructive agent behavior, privacy, and release controls all reinforce that capable agents need stronger guardrails and auditability.`;
}
function workSentence(_items, index) {
  return `${lead(index, 'The workplace signal is mixed')}: AI is increasing the leverage of small teams while making judgment, explanation, and sustainable workflows more important than raw output volume.`;
}
function genericBrief(items) {
  const sources = new Set(items.map((item) => item.sourceId)).size;
  return `Today’s updates span ${sources} independent sources. The common thread is a shift from AI capability demos toward the practical work of making systems reliable, economical, and useful in production.`;
}
function present(items, names) { return names.filter((name) => has(items, name)); }
function has(items, needle) { const n = needle.toLowerCase(); return items.some((item) => `${item.title} ${item.oneLiner ?? ''} ${item.summary ?? ''}`.toLowerCase().includes(n)); }
function naturalList(values) { return values.length < 2 ? values[0] ?? '' : values.length === 2 ? `${values[0]} and ${values[1]}` : `${values.slice(0, -1).join(', ')}, and ${values.at(-1)}`; }
function lead(_index, text) { return text; }
