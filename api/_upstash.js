// Minimal Upstash Redis REST client using fetch (zero dependencies).
// Reads UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN from environment variables.

export const SHARED_TTL_SECONDS = 24 * 60 * 60; // 24 hours

function config() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

export async function upstashGet(key, fetchImpl = globalThis.fetch) {
  const cfg = config();
  if (!cfg) return null;
  try {
    const res = await fetchImpl(`${cfg.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
    });
    if (!res.ok) return null;
    const body = await res.json();
    if (body?.result == null) return null;
    return typeof body.result === 'string' ? JSON.parse(body.result) : body.result;
  } catch {
    return null;
  }
}

export async function upstashSet(key, value, ttlSeconds = SHARED_TTL_SECONDS, fetchImpl = globalThis.fetch) {
  const cfg = config();
  if (!cfg) return false;
  try {
    const res = await fetchImpl(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['SET', key, JSON.stringify(value), 'EX', ttlSeconds]),
    });
    return res.ok;
  } catch {
    return false;
  }
}
