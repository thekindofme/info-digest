import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export function safeName(value) {
  return String(value).normalize('NFKD').replace(/[/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';
}
export async function exportDailyPlaylist({ items, date, musicDir, onProgress = () => {}, importToMusic = true }) {
  const folder = join(musicDir, 'Info Digest', date);
  mkdirSync(folder, { recursive: true });
  const files = [];
  for (const [index, item] of items.entries()) {
    const prefix = `${date} ${String(index + 1).padStart(2, '0')}`;
    onProgress({ index, total: items.length, title: item.title });
    try {
      if (['youtube', 'podcast', 'talk'].includes(item.sourceType)) {
        const out = join(folder, `${prefix} ${safeName(item.title)}.m4a`);
        await command('yt-dlp', ['-x', '--audio-format', 'm4a', '--embed-metadata', '-o', out, item.url]);
        files.push(out);
      } else {
        const out = join(folder, `${prefix} ${safeName(item.title)}.m4a`);
        await narrate(`${item.title}. ${item.summary || item.oneLiner || item.description || ''}`, out);
        files.push(out);
      }
    } catch (error) { onProgress({ index, total: items.length, title: item.title, error: error.message }); }
  }
  const playlist = join(musicDir, 'Info Digest', 'Info Digest Daily.m3u8');
  writeFileSync(playlist, '#EXTM3U\n' + files.map((f) => f).join('\n') + '\n');
  if (importToMusic && process.platform === 'darwin' && files.length) await importPlaylist(files, 'Info Digest Daily');
  return { folder, playlist, files };
}

async function narrate(text, out) {
  if (process.platform !== 'darwin') throw new Error('Article narration currently requires macOS');
  const aiff = out.replace(/\.m4a$/, '.aiff');
  await command('say', ['-o', aiff, text]);
  try { await command('afconvert', ['-f', 'm4af', '-d', 'aac', aiff, out]); }
  finally { if (existsSync(aiff)) await command('rm', [aiff]); }
}

async function importPlaylist(files, name) {
  const script = `tell application "Music"\nif not (exists user playlist "${name}") then make new user playlist with properties {name:"${name}"}\nset p to user playlist "${name}"\n${files.map((f) => `add POSIX file "${f.replaceAll('"', '\\"')}" to p`).join('\n')}\nend tell`;
  await command('osascript', ['-e', script]);
}

function command(bin, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve() : reject(new Error(`${bin} failed: ${err.slice(-500)}`)));
  });
}
