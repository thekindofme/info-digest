import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

export function packageApp({ install = false, root = projectRoot, run = spawnSync } = {}) {
  removeLegacyLooseBundles(root);
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'info-digest-build-'));
  const outputDir = join(temporaryRoot, 'output');
  try {
    execute(run, join(root, 'node_modules', '.bin', 'electron-builder'), ['--mac', 'dir', `--config.directories.output=${outputDir}`], { cwd: root });
    const builtApp = findBuiltApp(outputDir);
    if (install) {
      const destination = '/Applications/Info Digest.app';
      const staging = '/Applications/.Info Digest.app.installing';
      rmSync(staging, { recursive: true, force: true });
      execute(run, '/usr/bin/ditto', [builtApp, staging]);
      execute(run, '/usr/bin/osascript', ['-e', 'tell application "Info Digest" to quit'], { allowFailure: true });
      waitForAppExit(run);
      rmSync(destination, { recursive: true, force: true });
      renameSync(staging, destination);
      execute(run, '/usr/bin/open', ['-a', destination]);
      return destination;
    }
    const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
    const artifacts = join(root, 'dist');
    const archive = join(artifacts, `Info-Digest-${version}-mac-arm64.zip`);
    mkdirSync(artifacts, { recursive: true });
    rmSync(archive, { force: true });
    execute(run, '/usr/bin/ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', builtApp, archive]);
    return archive;
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
}

export function removeLegacyLooseBundles(root) {
  for (const directory of ['mac', 'mac-arm64', 'mac-universal']) {
    const path = join(root, 'dist', directory);
    if (existsSync(join(path, 'Info Digest.app'))) rmSync(path, { recursive: true, force: true });
  }
}

export function waitForAppExit(run = spawnSync, { attempts = 50, pause = (milliseconds) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds) } = {}) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const result = run('/usr/bin/pgrep', ['-x', 'Info Digest'], { stdio: 'ignore' });
    if (result.status !== 0) return;
    pause(100);
  }
  throw new Error('Info Digest did not quit; installation was not changed');
}

function findBuiltApp(outputDir) {
  for (const directory of ['mac-arm64', 'mac', 'mac-universal']) {
    const candidate = join(outputDir, directory, 'Info Digest.app');
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`Electron Builder did not produce Info Digest.app in ${basename(outputDir)}`);
}

function execute(run, command, args, { cwd, allowFailure = false } = {}) {
  const result = run(command, args, { cwd, stdio: 'inherit' });
  if (!allowFailure && (result.error || result.status !== 0)) {
    throw result.error ?? new Error(`${basename(command)} exited ${result.status}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = packageApp({ install: process.argv.includes('--install') });
  console.log(`${process.argv.includes('--install') ? 'Installed' : 'Packaged'} ${path}`);
}
