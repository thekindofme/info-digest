import test from 'node:test'; import assert from 'node:assert/strict';
import { loadReadIds, markRead, READ_STORAGE_KEY } from './read-state.js';
function memory(value = null) { return { value, getItem() { return this.value; }, setItem(_key, next) { this.value = next; } }; }
test('read state persists uniquely and tolerates corrupt storage',()=>{const storage=memory();const ids=loadReadIds(storage);assert.equal(markRead(storage,ids,'item-1'),true);assert.equal(markRead(storage,ids,'item-1'),false);assert.deepEqual([...loadReadIds(storage)],['item-1']);assert.equal(READ_STORAGE_KEY,'info-digest.read-items.v1');assert.equal(loadReadIds(memory('{bad')).size,0)});
