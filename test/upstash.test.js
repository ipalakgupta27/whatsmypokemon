import test from 'node:test';
import assert from 'node:assert/strict';
import { SHARED_TTL_SECONDS, upstashGet, upstashSet } from '../api/_upstash.js';

test('upstashGet and upstashSet return null/false when env vars are missing', async () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    assert.equal(await upstashGet('ghp:v1:octocat'), null);
    assert.equal(await upstashSet('ghp:v1:octocat', { at: 1 }), false);
  } finally {
    if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevToken !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
  }
});

test('upstashSet and upstashGet send REST requests with Bearer token and parse JSON', async () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io/';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'secret-token';

  const store = new Map();
  const mockFetch = async (url, opts = {}) => {
    assert.equal(opts.headers?.Authorization, 'Bearer secret-token');
    if (opts.method === 'POST') {
      const [cmd, key, val, ex, ttl] = JSON.parse(opts.body);
      assert.equal(cmd, 'SET');
      assert.equal(ex, 'EX');
      assert.equal(ttl, SHARED_TTL_SECONDS);
      store.set(key, val);
      return { ok: true, json: async () => ({ result: 'OK' }) };
    }
    const key = decodeURIComponent(url.split('/get/')[1]);
    return { ok: true, json: async () => ({ result: store.get(key) ?? null }) };
  };

  try {
    assert.equal(await upstashSet('ghp:v1:octocat', { at: 42, user: { login: 'octocat' } }, SHARED_TTL_SECONDS, mockFetch), true);
    assert.deepEqual(await upstashGet('ghp:v1:octocat', mockFetch), { at: 42, user: { login: 'octocat' } });
    assert.equal(await upstashGet('ghp:v1:nobody', mockFetch), null);
  } finally {
    if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    else delete process.env.UPSTASH_REDIS_REST_URL;
    if (prevToken !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
    else delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
});
