import test from 'node:test';
import assert from 'node:assert/strict';
import { localDate } from '../src/date.js';

test('localDate uses the calendar day in the process timezone', () => {
  const local = new Date(2026, 6, 20, 8, 0, 0);
  assert.equal(localDate(local), '2026-07-20');
});
