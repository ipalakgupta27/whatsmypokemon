// One Pokémon per year. Each past year is read as of 31 December: the repos that existed by then and
// that year's public contribution calendar, run through the same rules as the live card.
// The current year is the live card itself.
import { assign } from './rules.js';
import { TTL, read, write } from './store.js';

const DAY = 864e5;
const API = 'https://github-contributions-api.jogruber.de/v4/';
const calKey = (login) => `ghp:cal:v1:${login.toLowerCase()}`;
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

export class CalendarError extends Error {}

// Public contribution counts per day, as { 2024: [['2024-03-02', 5], ...] } with quiet days left out.
export async function calendar(login, { force = false } = {}) {
  const hit = read(calKey(login));
  if (hit && !force && Date.now() - hit.at < TTL) return hit.years;
  try {
    const apiRes = await fetch(`/api/calendar?u=${encodeURIComponent(login)}${force ? '&force=1' : ''}`);
    if (apiRes.ok) {
      const { years } = await apiRes.json();
      if (years) {
        write(calKey(login), { at: Date.now(), years });
        return years;
      }
    }
  } catch { /* Static hosting without /api/calendar falls through. */ }
  try {
    let res;
    try { res = await fetch(`${API}${encodeURIComponent(login)}?y=all`, { signal: AbortSignal.timeout(8000) }); } catch { throw new CalendarError('offline'); }
    if (!res.ok) throw new CalendarError(`status ${res.status}`);
    const years = {};
    for (const { date, count } of (await res.json()).contributions ?? []) {
      if (count > 0) (years[date.slice(0, 4)] ??= []).push([date, count]);
    }
    write(calKey(login), { at: Date.now(), years });
    return years;
  } catch (e) {
    if (hit) return hit.years; // an older saved copy beats no years at all
    throw e;
  }
}

// The inputs the rules need for one year, and nothing from before it.
// "Worked on that year" means created that year, or last pushed that year.
export function yearData(data, days, year, now = Date.now()) {
  const created = new Date(data.user.created_at).getTime();
  const current = year === new Date(now).getUTCFullYear();
  const begin = Date.UTC(year, 0, 1);
  const end = current ? now : Date.UTC(year, 11, 31, 23, 59, 59);
  const start = Math.max(begin, created);
  const login = data.user.login;
  const kept = (days ?? []).filter(([d]) => Date.parse(`${d}T23:59:59Z`) >= created);
  const repos = data.repos.flatMap((r) => {
    const made = new Date(r.created_at).getTime();
    const pushed = Date.parse(r.pushed_at);
    const born = made >= begin && made <= end;
    if (!born && !(made < begin && pushed >= begin && pushed <= end)) return [];
    // Stars and forks are only known as today's totals. A repo made this year gets the share it had
    // by year end; an older repo's stars were earned over years we can't see, so they don't count.
    const part = born && now > made ? clamp((end - made) / (now - made)) : born ? 1 : 0;
    return [{ ...r, clipped: pushed > end, pushed_at: new Date(Math.min(pushed, end)).toISOString(),
      stargazers_count: Math.round(r.stargazers_count * part), forks_count: Math.round(r.forks_count * part) }];
  });
  const user = { ...data.user, followers: 0, following: 0, public_repos: repos.length };
  const events = kept.map(([d, n]) => ({ type: 'PushEvent', created_at: `${d}T12:00:00Z`, repo: { name: `${login}/x` }, payload: { size: n } }));
  return {
    data: { user, repos, events }, now: end,
    opts: { yearOnly: true, span: Math.max(1, Math.ceil((end - start) / DAY)), rateFull: 0.5, gapFull: 45, burstMin: 8, label: String(year), current, real: current ? data.events : undefined, total: kept.reduce((a, [, n]) => a + n, 0) },
  };
}

// One card per year, up to the most recent 10 years (read up to today), oldest first.
// Each card comes from its own year alone, so a quiet year can sit below a busy one.
export function timeline(data, years, now = Date.now()) {
  const out = [];
  const endYear = new Date(now).getUTCFullYear();
  const startYear = Math.max(new Date(data.user.created_at).getUTCFullYear(), endYear - 9);
  for (let y = startYear; y <= endYear; y++) {
    const { data: d, now: at, opts } = yearData(data, years[y], y, now);
    const r = { ...assign(d, at, opts), year: y };
    r.next = story(out.at(-1) ?? null, r, opts.current);
    out.push(r);
  }
  return out;
}

// What stood out in that year, in a few words.
export function change(before, after) {
  const s = after.signals;
  const days = s?.activeDays ?? 0;
  const total = s?.total ?? 0;
  const commits = total ? `${total.toLocaleString()} commit${total === 1 ? '' : 's'}` : `${days} active day${days === 1 ? '' : 's'}`;
  if (!before) return total ? `First year · ${commits}` : 'First year';
  if (after.gate === 'dormant') return days ? `Quiet year · ${days} active day${days === 1 ? '' : 's'}` : 'Quiet year';
  if (after.gate === 'sporadic') return `Light year · ${commits}`;
  if (after.family === before.family && after.stage.id !== before.stage.id) {
    return `${before.stage.name} → ${after.stage.name}`;
  }
  if (after.family === 'ditto') return `Mostly forks · ${commits}`;
  if (after.topLanguage && days) return `${after.topLanguage} · ${days} active day${days === 1 ? '' : 's'}`;
  if (after.stage.id === before.stage.id) return `Still ${after.stage.name} · ${commits}`;
  return days ? `${days} active day${days === 1 ? '' : 's'} · ${commits}` : after.ability;
}

// The line under a year's card: only what the card doesn't already say, so often nothing.
function story(before, r, current) {
  const levels = current && r.stage.nextAt ? r.stage.nextAt - r.level : 0;
  if (levels > 0) return `${levels} level${levels === 1 ? '' : 's'} to ${r.stage.nextName ?? 'its next form'} if the year keeps going like this.`;
  return before ? '' : 'The first year on GitHub.';
}

// Columns for n cards, at most `max`: rows come out even where they can, and otherwise the last row
// is as full as possible, so no card is left alone (7 is 4 + 3).
export function columns(n, max) {
  if (n <= 4) return 4;
  const lastRow = (c) => (n % c || c) / c;
  let best = 3;
  for (let c = 4; c <= max; c++) if (lastRow(c) >= lastRow(best)) best = c;
  return best;
}
