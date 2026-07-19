import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const execFileP = promisify(execFile);

/**
 * Fetch an auto/manual transcript for a YouTube URL via yt-dlp subtitles.
 * Returns { text, durationSec } — text null if no captions exist.
 */
export async function fetchYouTubeTranscript(url, { timeoutMs = 120_000 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'digest-sub-'));
  try {
    const { stdout } = await execFileP('yt-dlp', [
      '--skip-download',
      '--no-simulate', // --print alone implies simulate, which suppresses subtitle writing
      '--write-auto-subs', '--write-subs',
      '--sub-langs', 'en.*,en',
      '--sub-format', 'vtt',
      '--print', '%(duration)s',
      '--no-warnings',
      '-o', join(dir, 'sub'),
      url,
    ], { timeout: timeoutMs });
    const durationSec = Number.parseInt(stdout.trim(), 10) || null;
    const vtt = readdirSync(dir).find((f) => f.endsWith('.vtt'));
    const text = vtt ? vttToText(readFileSync(join(dir, vtt), 'utf8')) : null;
    return { text, durationSec };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Pure: WebVTT -> deduplicated plain text. Auto-captions repeat lines across cues. */
export function vttToText(vtt) {
  const lines = String(vtt).split('\n');
  const out = [];
  let prev = '';
  for (const raw of lines) {
    const line = raw
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&gt;/g, '>').replace(/&lt;/g, '<')
      .trim();
    if (!line) continue;
    if (line === 'WEBVTT' || /^(Kind|Language):/.test(line)) continue;
    if (/^\d{2}:\d{2}/.test(line) && line.includes('-->')) continue;
    if (/^\d+$/.test(line)) continue;
    if (line === prev) continue;
    out.push(line);
    prev = line;
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}
