import test from 'node:test';
import assert from 'node:assert/strict';
import { timeline, yearData, columns, peakYear, yearStats } from '../js/years.js';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const ago = (d) => new Date(NOW - d * 864e5).toISOString();
const repo = (o = {}) => ({ name: 'thing', description: null, fork: false, size: 10, archived: false, stargazers_count: 0, forks_count: 0, language: 'TypeScript', topics: [], homepage: null, created_at: '2023-03-01T00:00:00Z', pushed_at: ago(3), ...o });
const user = (o = {}) => ({ login: 'someone', name: null, followers: 12, following: 3, public_repos: 0, created_at: '2023-02-10T00:00:00Z', ...o });
const days = (year, n) => Array.from({ length: n }, (_, i) => [new Date(Date.UTC(year, 0, 1 + i * 2)).toISOString().slice(0, 10), 3]);
const data = (repos = [repo()], u = {}) => ({ user: user({ public_repos: repos.length, ...u }), repos, events: [] });

test('an account gets one card for each year from the year it was created, through this one (max 10 years)', () => {
  const cards = timeline(data(), { 2023: days(2023, 100), 2024: days(2024, 150), 2025: days(2025, 150), 2026: days(2026, 160) }, NOW);
  assert.deepEqual(cards.map((c) => c.year), [2023, 2024, 2025, 2026]);
  assert.ok(cards.every((c) => c.login === 'someone'));

  const oldCards = timeline(data([repo({ created_at: '2011-01-01T00:00:00Z' })], { created_at: '2011-01-01T00:00:00Z' }), {}, NOW);
  assert.equal(oldCards.length, 10);
  assert.deepEqual(oldCards.map((c) => c.year), [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
});

test('each year stands alone: its card is the same whatever the other years held', () => {
  const alone = timeline(data(), { 2024: days(2024, 150) }, NOW).find((c) => c.year === 2024);
  const withOthers = timeline(data(), { 2023: days(2023, 300), 2024: days(2024, 150), 2025: days(2025, 5), 2026: days(2026, 100) }, NOW).find((c) => c.year === 2024);
  assert.equal(withOthers.level, alone.level);
  assert.equal(withOthers.stage.id, alone.stage.id);
});

test('a quiet year drops below a busy one, and a veteran who barely showed up is Snorlax', () => {
  const cards = timeline(data(), { 2023: days(2023, 150), 2024: [['2024-05-01', 2]], 2025: days(2025, 150), 2026: days(2026, 100) }, NOW);
  const [busy, quiet] = cards;
  assert.ok(quiet.level < busy.level, `${busy.level} -> ${quiet.level}`);
  assert.equal(quiet.stage.name, 'Snorlax');
  assert.equal(quiet.gate, 'dormant');
});

test('a year is read on its own: later repos, older quiet repos and activity before the account existed do not count', () => {
  const repos = [repo(), repo({ name: 'later', created_at: '2025-06-01T00:00:00Z' }),
    repo({ name: 'old-quiet', created_at: '2020-01-01T00:00:00Z', pushed_at: '2021-01-01T00:00:00Z' })];
  const y = yearData(data(repos, { public_repos: 3 }), [['2023-01-05', 9], ['2023-04-01', 4]], 2023, NOW);
  assert.deepEqual(y.data.repos.map((r) => r.name), ['thing']); // made in 2023; 'later' is 2025; 'old-quiet' was last touched in 2021
  assert.equal(y.data.events.length, 1); // 5 January is before 10 February
  assert.equal(y.opts.total, 4);
  assert.equal(y.data.user.followers, 0);
  assert.equal(y.opts.yearOnly, true);
});

test("stars count only for repos made that year, as a share of today's total", () => {
  const r = [repo({ stargazers_count: 1000, created_at: '2023-01-01T00:00:00Z' })];
  const stars = (year) => yearData(data(r), [], year, NOW).data.repos[0]?.stargazers_count;
  assert.ok(stars(2023) > 0 && stars(2023) < 1000);
  assert.equal(stars(2024), undefined);  // not touched in 2024
  assert.equal(stars(2026), 0);          // pushed this year, but its stars were earned in earlier years
});

test('the current year is read up to today and keeps recent events for people-work', () => {
  const d = { ...data(), events: [{ type: 'PullRequestEvent', created_at: ago(2), repo: { name: 'other/repo' }, payload: {} }] };
  const y = yearData(d, [], 2026, NOW);
  assert.equal(y.opts.current, true);
  assert.equal(y.now, NOW);
  assert.equal(y.opts.real.length, 1);
});

test('each card says what happened that year', () => {
  const cards = timeline(data(), { 2023: days(2023, 150), 2024: days(2024, 150), 2025: [], 2026: days(2026, 150) }, NOW);
  assert.match(cards[0].next, /first year/i);
  for (const c of cards) assert.match(yearStats(c)[0], /^(.+ · )?\d+ active days?$/);
  assert.deepEqual(yearStats({ topLanguage: null, signals: { activeDays: 1, total: 1 } }), ['1 active day', '1 contribution']);
});

test('the peak year is the highest level, the latest on a tie, and needs two years', () => {
  assert.equal(peakYear([{ year: 1, level: 9 }, { year: 2, level: 64 }, { year: 3, level: 5 }]), 2);
  assert.equal(peakYear([{ year: 1, level: 5 }, { year: 2, level: 5 }]), 2);
  assert.equal(peakYear([{ year: 1, level: 5 }]), null);
});


test('no year is left alone on the last row', () => {
  assert.equal(columns(7, 5), 4);
  assert.equal(columns(6, 5), 3);
  for (let n = 5; n <= 25; n++) assert.notEqual(n % columns(n, 5), 1, `${n} years`);
});

test('the line under a card does not repeat its name and level', () => {
  const cards = timeline(data(), { 2023: days(2023, 150), 2024: days(2024, 150), 2025: [], 2026: days(2026, 150) }, NOW);
  for (const c of cards) assert.doesNotMatch(c.next, /at Lv/);
  assert.equal(cards[2].next, '');
});
