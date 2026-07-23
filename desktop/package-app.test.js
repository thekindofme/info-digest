import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { removeLegacyLooseBundles } from './package-app.js';

test('removes discoverable loose app bundles left by legacy builds', () => {
  const root = mkdtempSync(join(tmpdir(), 'digest-package-'));
  const bundle = join(root, 'dist', 'mac-arm64', 'Info Digest.app');
  mkdirSync(bundle, { recursive: true });
  removeLegacyLooseBundles(root);
  assert.equal(existsSync(bundle), false);
});
