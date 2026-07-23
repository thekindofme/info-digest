import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

export const DAILY_REFRESH_LABEL = 'com.yasith.infodigest.daily-refresh';

export function dailyLaunchAgentPlist({ executablePath, logPath }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${DAILY_REFRESH_LABEL}</string>
  <key>ProgramArguments</key><array><string>${xml(executablePath)}</string><string>--background-refresh</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>6</integer><key>Minute</key><integer>12</integer></dict>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>${xml(logPath)}</string>
  <key>StandardErrorPath</key><string>${xml(logPath)}</string>
</dict></plist>
`;
}

export function ensureDailyLaunchAgent({ executablePath, homeDir, uid = process.getuid?.(), run = spawnSync } = {}) {
  const agentsDir = join(homeDir, 'Library', 'LaunchAgents');
  const logsDir = join(homeDir, 'Library', 'Logs', 'Info Digest');
  const plistPath = join(agentsDir, `${DAILY_REFRESH_LABEL}.plist`);
  const legacyPath = join(agentsDir, 'com.yasith.daily-digest.plist');
  const logPath = join(logsDir, 'daily-refresh.log');
  const expected = dailyLaunchAgentPlist({ executablePath, logPath });
  mkdirSync(agentsDir, { recursive: true });
  mkdirSync(logsDir, { recursive: true });
  let retiredLegacy = false;
  if (existsSync(legacyPath)) {
    run('/bin/launchctl', ['bootout', `gui/${uid}`, legacyPath], { stdio: 'ignore' });
    renameSync(legacyPath, `${legacyPath}.disabled`);
    retiredLegacy = true;
  }
  const current = existsSync(plistPath) ? readFileSync(plistPath, 'utf8') : '';
  if (current === expected) return { changed: false, retiredLegacy, plistPath, logPath };
  writeFileSync(plistPath, expected);
  const domain = `gui/${uid}`;
  run('/bin/launchctl', ['bootout', domain, plistPath], { stdio: 'ignore' });
  const loaded = run('/bin/launchctl', ['bootstrap', domain, plistPath], { encoding: 'utf8' });
  if (loaded.status !== 0) throw new Error(`could not install daily refresh: ${(loaded.stderr || '').trim()}`);
  return { changed: true, retiredLegacy, plistPath, logPath };
}

function xml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}
