import test from 'node:test';
import assert from 'node:assert/strict';
import lookupHandler from '../api/lookup.js';
import calendarHandler from '../api/calendar.js';

function makeRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: null,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  };
}

function withEnv(vars, fn) {
  const prev = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return Promise.resolve().then(fn).finally(() => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
}

test('api/lookup rejects invalid usernames with 400', async () => {
  const res = makeRes();
  await lookupHandler({ url: '/api/lookup?u=bad%20name!' }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.kind, 'invalid');
});

test('api/lookup returns shared Upstash cache hit without calling GitHub', async () => {
  const cached = { at: 1234, user: { login: 'octocat' }, repos: [], events: [] };
  const prevFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls++;
    assert.ok(url.startsWith('https://upstash.test/get/'));
    return { ok: true, json: async () => ({ result: JSON.stringify(cached) }) };
  };

  try {
    await withEnv({ UPSTASH_REDIS_REST_URL: 'https://upstash.test', UPSTASH_REDIS_REST_TOKEN: 'tok' }, async () => {
      const res = makeRes();
      await lookupHandler({ url: '/api/lookup?u=Octocat' }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.cached, true);
      assert.equal(res.body.shared, true);
      assert.equal(res.body.user.login, 'octocat');
      assert.equal(calls, 1);
    });
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('api/lookup fetches GitHub on cache miss and stores result in Upstash', async () => {
  const prevFetch = globalThis.fetch;
  const saved = new Map();
  globalThis.fetch = async (url, opts = {}) => {
    if (url.startsWith('https://upstash.test/get/')) return { ok: true, json: async () => ({ result: null }) };
    if (url === 'https://upstash.test') {
      const [, k, v] = JSON.parse(opts.body);
      saved.set(k, JSON.parse(v));
      return { ok: true, json: async () => ({ result: 'OK' }) };
    }
    if (url === 'https://api.github.com/users/octocat') {
      return { ok: true, json: async () => ({ login: 'octocat', name: 'Octo', type: 'User', created_at: '2020-01-01T00:00:00Z', public_repos: 1, followers: 2, following: 3, ignored: 'x' }) };
    }
    if (url === 'https://api.github.com/users/octocat/repos?per_page=100&sort=pushed') {
      return { ok: true, json: async () => [{ name: 'hello', description: 'hi', fork: false, size: 10, archived: false, stargazers_count: 5, forks_count: 1, language: 'JS', topics: [], homepage: '', created_at: '2020-01-01T00:00:00Z', pushed_at: '2025-01-01T00:00:00Z', extra: 'drop' }] };
    }
    if (url === 'https://api.github.com/users/octocat/events/public?per_page=100') {
      return { ok: true, json: async () => [{ type: 'PushEvent', created_at: '2025-01-01T00:00:00Z', repo: { name: 'octocat/hello' }, payload: { size: 1, distinct_size: 1 } }] };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  try {
    await withEnv({ UPSTASH_REDIS_REST_URL: 'https://upstash.test', UPSTASH_REDIS_REST_TOKEN: 'tok' }, async () => {
      const res = makeRes();
      await lookupHandler({ url: '/api/lookup?u=octocat' }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.user.login, 'octocat');
      assert.equal('ignored' in res.body.user, false);
      assert.equal('extra' in res.body.repos[0], false);
      assert.ok(saved.has('ghp:v1:octocat'));
    });
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('api/lookup rejects Organization accounts with 422', async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (url.startsWith('https://upstash.test/get/')) return { ok: true, json: async () => ({ result: null }) };
    if (url === 'https://api.github.com/users/github') return { ok: true, json: async () => ({ login: 'github', type: 'Organization' }) };
    throw new Error(`Unexpected fetch: ${url}`);
  };

  try {
    await withEnv({ UPSTASH_REDIS_REST_URL: 'https://upstash.test', UPSTASH_REDIS_REST_TOKEN: 'tok' }, async () => {
      const res = makeRes();
      await lookupHandler({ url: '/api/lookup?u=github' }, res);
      assert.equal(res.statusCode, 422);
      assert.equal(res.body.kind, 'org');
    });
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('api/calendar returns shared cache hit and groups years on miss', async () => {
  const prevFetch = globalThis.fetch;
  const saved = new Map();
  globalThis.fetch = async (url, opts = {}) => {
    if (url.startsWith('https://upstash.test/get/')) {
      const key = decodeURIComponent(url.split('/get/')[1]);
      return { ok: true, json: async () => ({ result: saved.get(key) ?? null }) };
    }
    if (url === 'https://upstash.test') {
      const [, k, v] = JSON.parse(opts.body);
      saved.set(k, v);
      return { ok: true, json: async () => ({ result: 'OK' }) };
    }
    if (url.startsWith('https://github-contributions-api.jogruber.de/v4/octocat')) {
      return {
        ok: true,
        json: async () => ({
          contributions: [
            { date: '2024-01-01', count: 0 },
            { date: '2024-01-02', count: 3 },
            { date: '2025-02-03', count: 7 },
          ],
        }),
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  try {
    await withEnv({ UPSTASH_REDIS_REST_URL: 'https://upstash.test', UPSTASH_REDIS_REST_TOKEN: 'tok' }, async () => {
      const first = makeRes();
      await calendarHandler({ url: '/api/calendar?u=octocat' }, first);
      assert.equal(first.statusCode, 200);
      assert.deepEqual(first.body.years, { 2024: [['2024-01-02', 3]], 2025: [['2025-02-03', 7]] });
      assert.equal(first.body.cached, undefined);

      const second = makeRes();
      await calendarHandler({ url: '/api/calendar?u=octocat' }, second);
      assert.equal(second.statusCode, 200);
      assert.equal(second.body.cached, true);
      assert.equal(second.body.shared, true);
      assert.deepEqual(second.body.years, first.body.years);
    });
  } finally {
    globalThis.fetch = prevFetch;
  }
});
