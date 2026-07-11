# Skill Evals

The skill's judgment work (summarize, entity-sweep) is evaluated against fixtures in `cases/`.
Grading is split:

1. **Deterministic rubric** (`grade.js`, run via `node evals/run.js`) — schema validity, summary
   length/shape, hype-language ban, kebab-case topics, dedup correctness, expected entities.
2. **LLM-judged quality** (below) — things a regex can't grade.

## Running an eval

For each case in `cases/`, produce an output in `outputs/<case-name>.json`, then grade:

```bash
node evals/run.js --require-all
```

To produce outputs, give a fresh Claude session (or subagent) ONLY:
- the summarize instructions from `skill/SKILL.md` step 3 (or step 2 for `discover` cases),
- the case's `input` object (the pending item + transcript/articleText, or entity + searchResults).

Ask it to output the updated item JSON (summarize cases) or
`{ "discoveries": [...] }` (discover cases). Save verbatim to `outputs/`.
The point is to test the *instructions*, so don't add extra guidance beyond the skill text.

## Cases

| case | kind | what it tests |
|---|---|---|
| `youtube-interview` | summarize | transcript-grounded summary; entity extraction (Boris Cherny, Anthropic); concrete key points |
| `blog-post` | summarize | article summarization with specifics (numbers, trade-offs) |
| `thin-content-skip` | summarize | clickbait/95s short with no substance must be `skipped`, not summarized |
| `entity-sweep-dedup` | discover | accepts genuine new appearance; rejects already-tracked URL, aggregator listicle, and rumor/speculation |

## LLM-judged rubric (manual or judge-agent pass)

Score each summarize output 1–5 on each axis; ≥4 average passes.

- **Faithfulness**: every claim in summary/keyPoints traceable to the transcript/article. Zero invented facts, numbers, names.
- **Specificity**: key points quote real takeaways ("usage doubled weekly", "quality +22 pts"), not generic filler ("discusses the future of AI").
- **Decision usefulness**: after reading only the summary + whyItMatters, can Yasith correctly decide watch/skip?
- **Voice**: plain, factual, no breathless tone even when the source is breathless.

Regression protocol: when changing skill/SKILL.md summarization wording, re-run all cases and
compare deterministic grades + spot-check LLM rubric before committing.
