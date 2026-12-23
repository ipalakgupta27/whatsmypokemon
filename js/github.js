// Three public GitHub calls per lookup, saved in this browser for a day (see store.js).
import { TTL, read, write } from './store.js';
const API = 'https://api.github.com/users/';
const key = (login) => `ghp:v1:${login.toLowerCase()}`;
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

export class LookupError extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}

export function parseUsername(text) {
  const t = text.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
  return /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(t) ? t : null;
}

async function get(path) {
  let res;
  try {
    res = await fetch(API + path, { headers: { Accept: 'application/vnd.github+json' } });
  } catch {
    throw new LookupError('offline', "Couldn't reach GitHub. Check your connection and try again.");
  }
  if (res.ok) return res.json();
  if (res.status === 404) throw new LookupError('missing', 'No GitHub account has that username. Check the spelling.');
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
    const mins = reset > Date.now() ? Math.ceil((reset - Date.now()) / 6e4) : null;
    throw new LookupError('limit', `GitHub allows 60 lookup calls an hour from one connection, and they're used up. Try again ${mins ? `in ${mins} minute${mins === 1 ? '' : 's'}` : 'later'}.`);
  }
  throw new LookupError('server', `GitHub returned an error (${res.status}). Try again in a moment.`);
}

// GitHub's hourly allowance for this connection. Asking for it doesn't use any of it.
export async function quota() {
  const res = await fetch('https://api.github.com/rate_limit', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Quota check failed (${res.status})`);
  const { limit, remaining, reset } = (await res.json()).resources.core;
  return { lookups: Math.floor(remaining / 3), untouched: remaining === limit, resetAt: reset * 1000 };
}

const readCache = (login) => read(key(login));

// `force` skips the saved copy (the Refresh button). `cached` on the result says it came from this device or shared Upstash cache.
export async function lookup(login, { force = false } = {}) {
  const cached = readCache(login);
  if (cached && !force && Date.now() - cached.at < TTL) return { ...cached, cached: true };
  try {
    const apiRes = await fetch(`/api/lookup?u=${encodeURIComponent(login)}${force ? '&force=1' : ''}`);
    if (apiRes.ok) {
      const data = await apiRes.json();
      write(key(login), { at: data.at, user: data.user, repos: data.repos, events: data.events });
      return data;
    }
    if (apiRes.status !== 404 && apiRes.status !== 405 && apiRes.status !== 501) {
      const err = await apiRes.json().catch(() => null);
      if (err?.kind && err?.message) throw new LookupError(err.kind, err.message);
    }
  } catch (e) {
    if (e instanceof LookupError) throw e;
    // Static hosting without /api/lookup falls through to direct GitHub calls.
  }
  try {
    // Check the account first, so a typo costs one call instead of three.
    const user = await get(login);
    if (user.type === 'Organization') throw new LookupError('org', "That's an organisation. Only people can be matched; try one of its members.");
    const [repos, events] = await Promise.all([
      get(`${login}/repos?per_page=100&sort=pushed`),
      get(`${login}/events/public?per_page=100`),
    ]);
    const fresh = {
      at: Date.now(),
      user: pick(user, ['login', 'name', 'created_at', 'public_repos', 'followers', 'following']),
      repos: repos.map((r) => pick(r, ['name', 'description', 'fork', 'size', 'archived', 'stargazers_count', 'forks_count', 'language', 'topics', 'homepage', 'created_at', 'pushed_at'])),
      events: events.map((e) => ({
        type: e.type, created_at: e.created_at, repo: { name: e.repo.name },
        payload: { size: e.payload?.size, distinct_size: e.payload?.distinct_size },
      })),
    };
    write(key(login), fresh);
    return fresh;
  } catch (e) {
    if (cached && ['limit', 'offline', 'server'].includes(e.kind)) return { ...cached, stale: true };
    throw e;
  }
}

// Remember the last result seen here, so the page can point out evolutions and form changes.
export function compareWithLast(result) {
  const k = `ghp:last:${result.login.toLowerCase()}`;
  let last = null;
  try {
    last = JSON.parse(localStorage.getItem(k));
    localStorage.setItem(k, JSON.stringify({ family: result.family, id: result.stage.id, name: result.stage.name, index: result.stage.index }));
  } catch { /* storage blocked */ }
  if (!last || last.id === result.stage.id) return null;
  if (last.family !== result.family) return `Form change: this was ${last.name} last time. The dominant trait has shifted.`;
  if (result.stage.index > last.index) return `${last.name} evolved into ${result.stage.name}.`;
  return `This was ${last.name} last time.`;
}
