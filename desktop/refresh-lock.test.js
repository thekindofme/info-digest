import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { withRefreshLock } from './refresh-lock.js';

test('prevents overlapping refresh writers', async () => {
  const root = mkdtempSync(join(tmpdir(), 'digest-refresh-lock-'));
  let release;
  const first = withRefreshLock(root, () => new Promise((resolve) => { release = resolve; }));
  await assert.rejects(
    withRefreshLock(root, async () => {}),
    /Refresh already in progress/,
  );
  release();
  await first;
});

test('recovers a stale refresh lock', async () => {
  const root = mkdtempSync(join(tmpdir(), 'digest-stale-lock-'));
  writeFileSync(join(root, '.refresh.lock'), JSON.stringify({ pid: 999999, startedAt: '2020-01-01T00:00:00.000Z' }));
  const result = await withRefreshLock(root, async () => 'completed', { now: () => Date.parse('2026-07-24T00:00:00.000Z'), isProcessAlive: () => false });
  assert.equal(result, 'completed');
});
