import { closeSync, existsSync, openSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MAX_LOCK_AGE_MS = 2 * 60 * 60 * 1000;

export async function withRefreshLock(root, task, { now = Date.now, isProcessAlive = processAlive } = {}) {
  const path = join(root, '.refresh.lock');
  let descriptor;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      descriptor = openSync(path, 'wx');
      writeFileSync(descriptor, JSON.stringify({ pid: process.pid, startedAt: new Date(now()).toISOString() }));
      break;
    } catch (error) {
      if (error.code !== 'EEXIST' || attempt) throw error;
      const lock = readLock(path);
      const age = now() - (Date.parse(lock.startedAt) || statSync(path).mtimeMs);
      if (age < MAX_LOCK_AGE_MS && Number.isInteger(lock.pid) && isProcessAlive(lock.pid)) {
        throw new Error(`Refresh already in progress (pid ${lock.pid})`);
      }
      unlinkSync(path);
    }
  }
  try {
    return await task();
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
    if (existsSync(path)) {
      const lock = readLock(path);
      if (lock.pid === process.pid) unlinkSync(path);
    }
  }
}

function readLock(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')); }
  catch { return {}; }
}

function processAlive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { return error.code === 'EPERM'; }
}
