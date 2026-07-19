# Summary evaluation

This eval calibrates two separate Info Digest tasks:

1. a one-sentence, 160-character bottom-line takeaway;
2. a 2–3 sentence, 350–650-character short summary.

`summary-eval-set.json` contains 20 fixed source snapshots sampled across three digest days. Keeping the 8,000-character evidence snapshots makes later prompt comparisons reproducible even when a page or YouTube transcript changes.

## Run

Refresh the fixed evidence set from live application data when deliberately changing the dataset:

```sh
npm run eval:summaries:prepare -- "$HOME/Library/Application Support/info-digest/content"
```

Run both prompts through OpenCode. The harness retries responses that violate either output-length contract:

```sh
npm run eval:summaries
```

Build the Excel review workbook with the Codex spreadsheet runtime:

```sh
node evals/summaries/build-review-workbook.mjs
```

The workbook compares current production output with the split-prompt candidate. Fill in the yellow preferred-summary cells, assign 1–5 scores, add notes, and set each row to `Good` or `Needs revision`. Those judgments become the human reference for the next prompt iteration; the eval prompts should not replace production until the reviewed set shows the desired behavior.
