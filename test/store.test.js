import test from 'node:test';
import assert from 'node:assert/strict';
import { read, write } from '../js/store.js';

// A tiny stand-in for localStorage that can run out of room.
function fake(room = Infinity) {
  const m = new Map();
  const size = () => [...m.values()].reduce((a, v) => a + v.length, 0);
  return {
    get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k),
    setItem(k, v) { if (size() - (m.get(k)?.length ?? 0) + v.length > room) throw new Error('quota'); m.set(k, v); },
  };
}
const entry = (n, at) => ({ at, pad: 'x'.repeat(n) });

test('saves and reads back', () => {
  const s = fake();
  assert.equal(write('ghp:v1:octocat', entry(5, 1), s), true);
  assert.deepEqual(read('ghp:v1:octocat', s), entry(5, 1));
  assert.equal(read('ghp:v1:nobody', s), null);
});

test('when storage is full the oldest saved lookup makes room, and newer ones stay', () => {
  const s = fake(400);
  write('ghp:v1:old', entry(150, 100), s);
  write('ghp:cal:v1:mid', entry(150, 200), s);
  assert.equal(write('ghp:v1:new', entry(150, 300), s), true);
  assert.equal(read('ghp:v1:old', s), null);
  assert.ok(read('ghp:cal:v1:mid', s) && read('ghp:v1:new', s));
});

test("other things in storage are never evicted, and an entry too big for the space isn't saved", () => {
  const s = fake(200);
  s.setItem('somebody-elses-key', 'y'.repeat(100));
  write('ghp:v1:a', entry(20, 1), s);
  assert.equal(write('ghp:v1:huge', entry(500, 2), s), false);
  assert.equal(s.getItem('somebody-elses-key').length, 100);
});

test('only a few dozen users are kept', () => {
  const s = fake();
  for (let i = 0; i < 60; i++) write(`ghp:v1:user${i}`, entry(1, i), s);
  const kept = Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k) => k.startsWith('ghp:v1:'));
  assert.equal(kept.length, 40);
  assert.ok(kept.includes('ghp:v1:user59') && !kept.includes('ghp:v1:user0'));
});

test('blocked storage fails quietly', () => {
  const blocked = { length: 0, key: () => null, getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); }, removeItem() {} };
  assert.equal(write('ghp:v1:a', { at: 1 }, blocked), false);
  assert.equal(read('ghp:v1:a', blocked), null);
});
