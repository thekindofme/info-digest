import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
test('normal macOS quit marks the app as quitting before windows close',()=>{const source=readFileSync(new URL('./main.js',import.meta.url),'utf8');assert.match(source,/app\.on\('before-quit',[\s\S]*quitting = true/);assert.match(source,/if \(!quitting\).*event\.preventDefault/)});
