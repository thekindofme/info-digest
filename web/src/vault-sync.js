import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Scan the Obsidian "Information Consumption" folder and report URLs/names that
 * are not yet in the registry. Read-only: proposes, never mutates sources.yaml.
 * Returns { newUrls: [{url, file, line}], knownCount }
 */
export function diffVault(vaultPath, registry) {
  if (!existsSync(vaultPath)) throw new Error(`vault path not found: ${vaultPath}`);
  const known = new Set(
    registry.sources.flatMap((s) => [normUrl(s.url), s.feed && normUrl(s.feed)]).filter(Boolean)
  );
  const newUrls = [];
  let knownCount = 0;
  for (const file of readdirSync(vaultPath).filter((f) => f.endsWith('.md'))) {
    const lines = readFileSync(join(vaultPath, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const url of extractUrls(line)) {
        if (isTrackableSourceUrl(url)) {
          if (known.has(normUrl(url))) knownCount++;
          else newUrls.push({ url, file, line: i + 1 });
        }
      }
    });
  }
  // dedupe by normalized url
  const seen = new Set();
  return {
    newUrls: newUrls.filter((u) => {
      const k = normUrl(u.url);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }),
    knownCount,
  };
}

export function extractUrls(text) {
  return (String(text).match(/https?:\/\/[^\s)\]"']+/g) ?? []).map((u) => u.replace(/[.,;]+$/, ''));
}

/** Channel/site-level URLs are trackable; one-off video/post links are not. */
export function isTrackableSourceUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'youtu.be') {
      return /^\/(@[\w.-]+|c\/[\w.-]+|channel\/UC[\w-]{22})\/?$/.test(u.pathname);
    }
    if (host === 'x.com' || host === 'twitter.com') {
      return /^\/[\w]+\/?$/.test(u.pathname) && !u.pathname.includes('/status/');
    }
    if (host === 'github.com') return false;
    // Site roots and shallow paths count as sources; deep article paths do not.
    const depth = u.pathname.split('/').filter(Boolean).length;
    return depth <= 1;
  } catch {
    return false;
  }
}

function normUrl(url) {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, '') + u.pathname).replace(/\/+$/, '').toLowerCase();
  } catch {
    return String(url).toLowerCase();
  }
}
