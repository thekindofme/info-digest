const NAMED_ENTITIES = {
  amp: '&', apos: "'", gt: '>', lt: '<', quot: '"', nbsp: ' ',
  mdash: '—', ndash: '–', hellip: '…', middot: '·', bull: '•',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
  copy: '©', reg: '®', trade: '™', times: '×', minus: '−',
};

export function decodeHtmlEntities(value) {
  let text = String(value ?? '');
  for (let pass = 0; pass < 3; pass++) {
    const next = text
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => safeCodePoint(Number.parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, decimal) => safeCodePoint(Number(decimal)))
      .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
    if (next === text) break;
    text = next;
  }
  return text;
}

export function normalizeProse(value) {
  return decodeHtmlEntities(value)
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeItemText(item) {
  const normalized = { ...item };
  for (const field of ['title', 'description', 'oneLiner', 'summary', 'whyItMatters']) {
    if (typeof normalized[field] === 'string') normalized[field] = normalizeProse(normalized[field]);
  }
  if (Array.isArray(normalized.keyPoints)) normalized.keyPoints = normalized.keyPoints.map(normalizeProse);
  return normalized;
}

function safeCodePoint(value) {
  try { return String.fromCodePoint(value); } catch { return '�'; }
}
