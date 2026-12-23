import { parseUsername } from '../js/github.js';
import { SHARED_TTL_SECONDS, upstashGet, upstashSet } from './_upstash.js';

const API = 'https://github-contributions-api.jogruber.de/v4/';
const calKey = (login) => `ghp:cal:v1:${login.toLowerCase()}`;

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const login = parseUsername(url.searchParams.get('u') ?? '');
  const force = url.searchParams.get('force') === '1';
  if (!login) {
    res.status(400).json({ error: 'Invalid GitHub username.' });
    return;
  }

  const key = calKey(login);
  const hit = await upstashGet(key);
  if (hit && !force) {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
    res.status(200).json({ years: hit.years, cached: true, shared: true });
    return;
  }

  try {
    const upstream = await fetch(`${API}${encodeURIComponent(login)}?y=all`, { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) {
      if (hit) { res.status(200).json({ years: hit.years, stale: true, shared: true }); return; }
      res.status(502).json({ error: `status ${upstream.status}` });
      return;
    }
    const years = {};
    for (const { date, count } of (await upstream.json()).contributions ?? []) {
      if (count > 0) (years[date.slice(0, 4)] ??= []).push([date, count]);
    }
    await upstashSet(key, { at: Date.now(), years }, SHARED_TTL_SECONDS);
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
    res.status(200).json({ years });
  } catch {
    if (hit) { res.status(200).json({ years: hit.years, stale: true, shared: true }); return; }
    res.status(502).json({ error: 'offline' });
  }
}
