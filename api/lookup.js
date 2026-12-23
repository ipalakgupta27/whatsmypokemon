import { parseUsername } from '../js/github.js';
import { SHARED_TTL_SECONDS, upstashGet, upstashSet } from './_upstash.js';

const API = 'https://api.github.com/users/';
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const cacheKey = (login) => `ghp:v1:${login.toLowerCase()}`;

function githubHeaders() {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'whatsmypokemon' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return headers;
}

async function ghGet(path) {
  let res;
  try {
    res = await fetch(API + path, { headers: githubHeaders() });
  } catch {
    return { error: { status: 502, kind: 'offline', message: "Couldn't reach GitHub. Check your connection and try again." } };
  }
  if (res.ok) return { data: await res.json() };
  if (res.status === 404) return { error: { status: 404, kind: 'missing', message: 'No GitHub account has that username. Check the spelling.' } };
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
    const mins = reset > Date.now() ? Math.ceil((reset - Date.now()) / 6e4) : null;
    return { error: { status: 429, kind: 'limit', message: `GitHub allows 60 lookup calls an hour from one connection, and they're used up. Try again ${mins ? `in ${mins} minute${mins === 1 ? '' : 's'}` : 'later'}.` } };
  }
  return { error: { status: 502, kind: 'server', message: `GitHub returned an error (${res.status}). Try again in a moment.` } };
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const login = parseUsername(url.searchParams.get('u') ?? '');
  const force = url.searchParams.get('force') === '1';
  if (!login) {
    res.status(400).json({ kind: 'invalid', message: 'Invalid GitHub username.' });
    return;
  }

  const key = cacheKey(login);
  const cached = await upstashGet(key);
  if (cached && !force) {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
    res.status(200).json({ ...cached, cached: true, shared: true });
    return;
  }

  const userRes = await ghGet(login);
  if (userRes.error) {
    if (cached && ['limit', 'offline', 'server'].includes(userRes.error.kind)) {
      res.status(200).json({ ...cached, stale: true, shared: true });
      return;
    }
    res.status(userRes.error.status).json({ kind: userRes.error.kind, message: userRes.error.message });
    return;
  }

  const user = userRes.data;
  if (user.type === 'Organization') {
    res.status(422).json({ kind: 'org', message: "That's an organisation. Only people can be matched; try one of its members." });
    return;
  }

  const [reposRes, eventsRes] = await Promise.all([
    ghGet(`${login}/repos?per_page=100&sort=pushed`),
    ghGet(`${login}/events/public?per_page=100`),
  ]);
  const err = reposRes.error || eventsRes.error;
  if (err) {
    if (cached && ['limit', 'offline', 'server'].includes(err.kind)) {
      res.status(200).json({ ...cached, stale: true, shared: true });
      return;
    }
    res.status(err.status).json({ kind: err.kind, message: err.message });
    return;
  }

  const fresh = {
    at: Date.now(),
    user: pick(user, ['login', 'name', 'created_at', 'public_repos', 'followers', 'following']),
    repos: reposRes.data.map((r) => pick(r, ['name', 'description', 'fork', 'size', 'archived', 'stargazers_count', 'forks_count', 'language', 'topics', 'homepage', 'created_at', 'pushed_at'])),
    events: eventsRes.data.map((e) => ({
      type: e.type,
      created_at: e.created_at,
      repo: { name: e.repo.name },
      payload: { size: e.payload?.size, distinct_size: e.payload?.distinct_size },
    })),
  };

  await upstashSet(key, fresh, SHARED_TTL_SECONDS);
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
  res.status(200).json(fresh);
}
