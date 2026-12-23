import test from 'node:test';
import assert from 'node:assert/strict';
import { lookup } from '../js/github.js';
import { calendar } from '../js/years.js';

function fakeStorage() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, v),
    removeItem: (k) => m.delete(k),
  };
}

test('lookup uses localStorage first, then /api/lookup, and falls back to GitHub on 404', async () => {
  const prevStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  globalThis.localStorage = fakeStorage();

  try {
    // 1. /api/lookup hit saves into localStorage
    const calls = [];
    globalThis.fetch = async (url) => {
      calls.push(url);
      if (url === '/api/lookup?u=octocat') {
        return {
          ok: true,
          json: async () => ({ at: Date.now(), cached: true, shared: true, user: { login: 'octocat' }, repos: [], events: [] }),
        };
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const fromApi = await lookup('octocat');
    assert.equal(fromApi.shared, true);
    assert.deepEqual(calls, ['/api/lookup?u=octocat']);

    // 2. Subsequent lookup for same username uses localStorage with zero fetch calls
    globalThis.fetch = async () => { throw new Error('Should not fetch when cached locally'); };
    const fromLocal = await lookup('Octocat');
    assert.equal(fromLocal.cached, true);
    assert.equal(fromLocal.user.login, 'octocat');

    // 3. Static-only hosting (/api/lookup -> 404) falls back to direct GitHub calls
    globalThis.localStorage = fakeStorage();
    const fallbackCalls = [];
    globalThis.fetch = async (url) => {
      fallbackCalls.push(url);
      if (url.startsWith('/api/lookup')) return { ok: false, status: 404 };
      if (url === 'https://api.github.com/users/torvalds') return { ok: true, json: async () => ({ login: 'torvalds', name: 'Linus', type: 'User', created_at: '2011-09-03T15:26:22Z', public_repos: 1, followers: 1, following: 0 }) };
      if (url.includes('/repos?')) return { ok: true, json: async () => [] };
      if (url.includes('/events/public?')) return { ok: true, json: async () => [] };
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const direct = await lookup('torvalds');
    assert.equal(direct.user.login, 'torvalds');
    assert.equal(fallbackCalls[0], '/api/lookup?u=torvalds');
    assert.ok(fallbackCalls.includes('https://api.github.com/users/torvalds'));
  } finally {
    globalThis.localStorage = prevStorage;
    globalThis.fetch = prevFetch;
  }
});

test('calendar uses /api/calendar and falls back to upstream on 404', async () => {
  const prevStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  globalThis.localStorage = fakeStorage();

  try {
    globalThis.fetch = async (url) => {
      if (url === '/api/calendar?u=octocat') return { ok: true, json: async () => ({ years: { 2025: [['2025-01-01', 4]] } }) };
      throw new Error(`Unexpected fetch: ${url}`);
    };
    assert.deepEqual(await calendar('octocat'), { 2025: [['2025-01-01', 4]] });

    // Local cache hit avoids any fetch
    globalThis.fetch = async () => { throw new Error('Should not fetch when cached locally'); };
    assert.deepEqual(await calendar('octocat'), { 2025: [['2025-01-01', 4]] });

    // Static fallback on 404
    globalThis.localStorage = fakeStorage();
    globalThis.fetch = async (url) => {
      if (url.startsWith('/api/calendar')) return { ok: false, status: 404 };
      return { ok: true, json: async () => ({ contributions: [{ date: '2024-06-01', count: 2 }] }) };
    };
    assert.deepEqual(await calendar('torvalds'), { 2024: [['2024-06-01', 2]] });
  } finally {
    globalThis.localStorage = prevStorage;
    globalThis.fetch = prevFetch;
  }
});
