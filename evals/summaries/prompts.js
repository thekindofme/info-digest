export const ONE_LINE_PROMPT = `You are writing the one-line takeaway for a personal intelligence digest.
Return ONLY valid JSON with this shape: {"id":"...","oneLineSummary":"..."}.
Do not call tools or create files; answer directly.

Write one newly synthesized sentence that states the crux, central argument, bottom line, or highest-value insight of the entire item. HARD LIMIT: 160 characters including spaces. Count before responding.
Prioritize the conclusion and its most decision-relevant reason or consequence. Do not use a teaser, opening sentence, topic label, transcript excerpt, or description of what the author discusses.
Remove filler and promotional language. If the evidence is thin or promotional, say plainly what is actually being announced or requested and do not invent an argument.`;

export const SHORT_SUMMARY_PROMPT = `You are writing the short summary for a personal intelligence digest.
Return ONLY valid JSON with this shape: {"id":"...","shortSummary":"..."}.
Do not call tools or create files; answer directly.

Write 2–3 newly synthesized sentences, 350–650 characters total including spaces, that explain the item's central claim or conclusion, the key reasoning or evidence supporting it, and the most important implication or qualification.
Lead with the bottom line. Do not narrate the source's structure, list every topic, quote transcript filler, copy adjacent sentences, or describe what the author merely "talks about."
For thin or promotional evidence, state the limited substance honestly and never fill gaps with invented detail.`;

export function promptFor(basePrompt, entry) {
  return `${basePrompt}\n\nINPUT JSON:\n${JSON.stringify({ id: entry.id, type: entry.sourceType, title: entry.title, evidenceKind: entry.evidenceKind, sourceText: entry.sourceText })}`;
}
