#!/usr/bin/env node
import fs from 'node:fs/promises';
import { SpreadsheetFile, Workbook } from '@oai/artifact-tool';

const [input = new URL('./summary-eval-results.json', import.meta.url).pathname, outputDir = new URL('../../outputs/summary-eval-2026-07-20', import.meta.url).pathname] = process.argv.slice(2);
const data = JSON.parse(await fs.readFile(input, 'utf8'));
await fs.mkdir(outputDir, { recursive: true });

const workbook = Workbook.create();
const review = workbook.worksheets.add('Review');
const evidence = workbook.worksheets.add('Source Evidence');
const prompts = workbook.worksheets.add('Prompts & Rubric');
workbook.comments.setSelf({ displayName: 'User' });

const navy = '#172033';
const blue = '#315C9B';
const cream = '#F7F4EC';
const paleBlue = '#EAF0F8';
const paleYellow = '#FFF4C2';
const paleGreen = '#E5F3EA';
const border = '#D5D9E2';
const muted = '#667085';

review.showGridLines = false;
review.getRange('A1:R1').merge();
review.getRange('A1').values = [['Info Digest Summary Evaluation — 20-item calibration set']];
review.getRange('A1:R1').format = { fill: navy, font: { bold: true, color: '#FFFFFF', size: 18 }, verticalAlignment: 'center' };
review.getRange('A1:R1').format.rowHeight = 34;
review.getRange('A2:R2').merge();
review.getRange('A2').values = [['Compare the current production summary with the split-prompt candidate. Enter your ideal wording in yellow cells; score each candidate from 1 (poor) to 5 (excellent).']];
review.getRange('A2:R2').format = { fill: cream, font: { color: muted, italic: true }, wrapText: true, verticalAlignment: 'center' };
review.getRange('A2:R2').format.rowHeight = 32;
review.getRange('A4:H4').values = [['Items', data.entries.length, 'Reviewed', null, 'Needs revision', null, 'Average one-line', null]];
review.getRange('D4').formulas = [['=COUNTIF(Q7:Q26,"<>Not reviewed")']];
review.getRange('F4').formulas = [['=COUNTIF(Q7:Q26,"Needs revision")']];
review.getRange('H4').formulas = [['=IFERROR(AVERAGE(J7:J26),0)']];
review.getRange('J4:O4').values = [['Average short', null, 'Days covered', 3, 'Articles', null]];
review.getRange('K4').formulas = [['=IFERROR(AVERAGE(O7:O26),0)']];
review.getRange('O4').formulas = [['=COUNTIF(C7:C26,"blog")']];
review.getRange('A4:O4').format = { fill: paleBlue, font: { bold: true, color: navy }, borders: { preset: 'outside', style: 'thin', color: border }, verticalAlignment: 'center' };
review.getRange('B4,D4,F4,H4,K4,M4,O4').format = { fill: '#FFFFFF', font: { bold: true, color: blue }, horizontalAlignment: 'center' };
review.getRange('H4,K4').format.numberFormat = '0.0';

const headers = ['#', 'Digest date', 'Format', 'Source', 'Title', 'URL', 'Current one-line', 'Eval one-line', 'Your preferred one-line', 'Score 1–5', 'One-line notes', 'Current short summary', 'Eval short summary', 'Your preferred short summary', 'Score 1–5', 'Short-summary notes', 'Review status', 'Evidence'];
review.getRange('A6:R6').values = [headers];
review.getRange('A6:R6').format = { fill: blue, font: { bold: true, color: '#FFFFFF' }, wrapText: true, verticalAlignment: 'center', horizontalAlignment: 'center', borders: { preset: 'inside', style: 'thin', color: '#FFFFFF' } };
review.getRange('A6:R6').format.rowHeight = 36;
const rows = data.entries.map((entry, index) => [index + 1, new Date(`${entry.digestDate}T12:00:00`), entry.sourceType, entry.sourceName, entry.title, entry.url, entry.productionOneLine, entry.evalOneLine, '', null, '', entry.productionShortSummary, entry.evalShortSummary, '', null, '', 'Not reviewed', entry.evidenceKind]);
review.getRange(`A7:R${6 + rows.length}`).values = rows;
review.getRange(`B7:B${6 + rows.length}`).format.numberFormat = 'yyyy-mm-dd';
review.getRange(`A7:R${6 + rows.length}`).format = { verticalAlignment: 'top', wrapText: true, borders: { insideHorizontal: { style: 'thin', color: border } } };
review.getRange(`I7:I${6 + rows.length}`).format = { fill: paleYellow, wrapText: true, verticalAlignment: 'top' };
review.getRange(`K7:K${6 + rows.length}`).format = { fill: paleYellow, wrapText: true, verticalAlignment: 'top' };
review.getRange(`N7:N${6 + rows.length}`).format = { fill: paleYellow, wrapText: true, verticalAlignment: 'top' };
review.getRange(`P7:Q${6 + rows.length}`).format = { fill: paleYellow, wrapText: true, verticalAlignment: 'top' };
review.getRange(`J7:J${6 + rows.length}`).dataValidation = { rule: { type: 'whole', operator: 'between', formula1: 1, formula2: 5 } };
review.getRange(`O7:O${6 + rows.length}`).dataValidation = { rule: { type: 'whole', operator: 'between', formula1: 1, formula2: 5 } };
review.getRange(`Q7:Q${6 + rows.length}`).dataValidation = { rule: { type: 'list', values: ['Not reviewed', 'Good', 'Needs revision'] } };
review.getRange(`Q7:Q${6 + rows.length}`).conditionalFormats.add('containsText', { text: 'Good', format: { fill: paleGreen, font: { color: '#17633A', bold: true } } });
review.getRange(`Q7:Q${6 + rows.length}`).conditionalFormats.add('containsText', { text: 'Needs revision', format: { fill: '#FCE8E6', font: { color: '#A61B1B', bold: true } } });
review.getRange(`A7:A${6 + rows.length}`).format.horizontalAlignment = 'center';
review.getRange(`J7:J${6 + rows.length}`).format.horizontalAlignment = 'center';
review.getRange(`O7:O${6 + rows.length}`).format.horizontalAlignment = 'center';
review.getRange(`A7:R${6 + rows.length}`).format.rowHeight = 112;
const widths = { A: 5, B: 12, C: 10, D: 20, E: 31, F: 18, G: 36, H: 36, I: 36, J: 10, K: 25, L: 48, M: 48, N: 48, O: 10, P: 25, Q: 16, R: 13 };
for (const [column, width] of Object.entries(widths)) review.getRange(`${column}:${column}`).format.columnWidth = width;
review.freezePanes.freezeRows(6);
review.freezePanes.freezeColumns(5);
const reviewTable = review.tables.add(`A6:R${6 + rows.length}`, true, 'SummaryReviewTable');
reviewTable.style = 'TableStyleMedium2';

evidence.showGridLines = false;
evidence.getRange('A1:H1').merge();
evidence.getRange('A1').values = [['Source evidence supplied to OpenCode']];
evidence.getRange('A1:H1').format = { fill: navy, font: { bold: true, color: '#FFFFFF', size: 17 }, verticalAlignment: 'center' };
evidence.getRange('A1:H1').format.rowHeight = 34;
evidence.getRange('A3:H3').values = [['ID', 'Date', 'Format', 'Source', 'Title', 'URL', 'Evidence kind', '8,000-character source snapshot']];
evidence.getRange('A3:H3').format = { fill: blue, font: { bold: true, color: '#FFFFFF' }, wrapText: true, horizontalAlignment: 'center' };
const evidenceRows = data.entries.map((entry) => [entry.id, new Date(`${entry.digestDate}T12:00:00`), entry.sourceType, entry.sourceName, entry.title, entry.url, entry.evidenceKind, entry.sourceText]);
evidence.getRange(`A4:H${3 + evidenceRows.length}`).values = evidenceRows;
evidence.getRange(`B4:B${3 + evidenceRows.length}`).format.numberFormat = 'yyyy-mm-dd';
evidence.getRange(`A4:H${3 + evidenceRows.length}`).format = { verticalAlignment: 'top', wrapText: true, borders: { insideHorizontal: { style: 'thin', color: border } } };
evidence.getRange(`A4:H${3 + evidenceRows.length}`).format.rowHeight = 150;
for (const [column, width] of Object.entries({ A: 14, B: 12, C: 10, D: 22, E: 34, F: 24, G: 15, H: 100 })) evidence.getRange(`${column}:${column}`).format.columnWidth = width;
evidence.freezePanes.freezeRows(3);
evidence.tables.add(`A3:H${3 + evidenceRows.length}`, true, 'SourceEvidenceTable').style = 'TableStyleMedium2';

prompts.showGridLines = false;
prompts.getRange('A1:F1').merge();
prompts.getRange('A1').values = [['Prompts and scoring rubric']];
prompts.getRange('A1:F1').format = { fill: navy, font: { bold: true, color: '#FFFFFF', size: 17 }, verticalAlignment: 'center' };
prompts.getRange('A1:F1').format.rowHeight = 34;
prompts.getRange('A3:A4').values = [['One-line prompt'], ['Short-summary prompt']];
prompts.getRange('B3:F3').merge();
prompts.getRange('B4:F4').merge();
prompts.getRange('B3').values = [[data.prompts.oneLine]];
prompts.getRange('B4').values = [[data.prompts.shortSummary]];
prompts.getRange('A3:A4').format = { fill: blue, font: { bold: true, color: '#FFFFFF' }, verticalAlignment: 'top', wrapText: true };
prompts.getRange('B3:F4').format = { fill: cream, wrapText: true, verticalAlignment: 'top', borders: { preset: 'outside', style: 'thin', color: border } };
prompts.getRange('A3:F4').format.rowHeight = 126;
prompts.getRange('A6:F6').values = [['Score', 'Meaning', 'Crux captured?', 'Faithful?', 'Concise?', 'Useful?']];
prompts.getRange('A6:F6').format = { fill: blue, font: { bold: true, color: '#FFFFFF' }, horizontalAlignment: 'center' };
prompts.getRange('A7:F11').values = [
  [5, 'Excellent; keep as-is', 'Exact central takeaway', 'No material distortion', 'No wasted words', 'Changes understanding or action'],
  [4, 'Good; minor edit', 'Main point is clear', 'Small omission only', 'Mostly tight', 'Clearly worthwhile'],
  [3, 'Usable; needs edit', 'Partly captured', 'Broadly accurate', 'Some filler', 'Moderately useful'],
  [2, 'Weak', 'Focuses on a sub-point', 'Important nuance missing', 'Excerpt-like or vague', 'Low information gain'],
  [1, 'Incorrect or unusable', 'Misses the crux', 'Invented or misleading', 'Teaser/topic label', 'No useful takeaway'],
];
prompts.getRange('A7:F11').format = { wrapText: true, verticalAlignment: 'top', borders: { insideHorizontal: { style: 'thin', color: border } } };
prompts.getRange('A7:F11').format.rowHeight = 48;
for (const [column, width] of Object.entries({ A: 16, B: 24, C: 27, D: 25, E: 25, F: 30 })) prompts.getRange(`${column}:${column}`).format.columnWidth = width;
prompts.freezePanes.freezeRows(1);

const keyRange = await workbook.inspect({ kind: 'table', range: 'Review!A4:R10', include: 'values,formulas', tableMaxRows: 10, tableMaxCols: 18 });
console.log(keyRange.ndjson);
const errors = await workbook.inspect({ kind: 'match', searchTerm: '#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A', options: { useRegex: true, maxResults: 100 }, summary: 'final formula error scan' });
console.log(errors.ndjson);
for (const sheetName of ['Review', 'Source Evidence', 'Prompts & Rubric']) {
  const preview = await workbook.render({ sheetName, autoCrop: 'all', scale: 1, format: 'png' });
  await fs.writeFile(`${outputDir}/${sheetName.toLowerCase().replaceAll(/[^a-z]+/g, '-')}.png`, new Uint8Array(await preview.arrayBuffer()));
}
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
const output = `${outputDir}/Info-Digest-Summary-Eval-Review.xlsx`;
await xlsx.save(output);
console.log(output);
