import test from 'node:test';
import assert from 'node:assert/strict';
import { assign, isShiny, levelOf, readSignals, statMeanings } from '../js/rules.js';
import { FAMILIES } from '../js/species.js';
import { parseUsername } from '../js/github.js';
import { DEMOS, demoProfile } from '../js/demo.js';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const ago = (d) => new Date(NOW - d * 864e5).toISOString();
const user = (o = {}) => ({ login: 'someone', name: null, followers: 5, following: 5, public_repos: 0, created_at: ago(2000), ...o });
const repo = (o = {}) => ({ name: 'thing', description: null, fork: false, size: 10, archived: false, stargazers_count: 0, forks_count: 0, language: 'TypeScript', topics: [], homepage: null, created_at: ago(200), pushed_at: ago(3), ...o });
const push = (d, repoName = 'someone/thing') => ({ type: 'PushEvent', created_at: ago(d), repo: { name: repoName }, payload: {} });
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const run = (u, repos, events) => assign({ user: user({ public_repos: repos.length, ...u }), repos, events }, NOW);

test('worked example: new steady account is a low-level Caterpie', () => {
  const r = run({ created_at: ago(100) }, many(2, () => repo({ created_at: ago(95) })), [1, 8, 15, 22, 28].map((d) => push(d)));
  assert.equal(r.stage.name, 'Caterpie');
  assert.ok(r.level >= 5 && r.level < 18, `level ${r.level}`);
  assert.equal(r.nature, 'Quiet');
});

test('worked example: many repos and languages is a branched Eevee', () => {
  const langs = ['TypeScript', 'JavaScript', 'TypeScript', 'Python', 'Go', 'Rust', 'Ruby', 'Vue', 'Java'];
  const r = run({}, many(40, (i) => repo({ language: langs[i % 9], created_at: ago(30 * i + 5), pushed_at: ago(30 * i + 2), stargazers_count: 1 })), [2, 9, 17, 25].map((d) => push(d)));
  assert.equal(r.family, 'eevee');
  assert.equal(r.stage.name, 'Sylveon');
  assert.equal(r.nature, 'Bold');
  assert.ok(r.level >= 30 && r.level <= 48, `level ${r.level}`);
});

test('worked example: daily small pushes is the Pikachu line', () => {
  const r = run({}, many(9, (i) => repo({ stargazers_count: 2, created_at: ago(300 - i) })), many(56, (i) => push(i / 2)));
  assert.equal(r.family, 'pikachu');
  assert.equal(r.nature, 'Jolly');
  assert.ok(r.stats.Speed > 90);
});

test('worked example: famous veteran is Dragonite, or Mewtwo with an AI signal', () => {
  const repos = many(60, () => repo({ language: 'C', stargazers_count: 3000, forks_count: 400, created_at: ago(4000) }));
  const events = many(90, (i) => (i % 3 ? push(i / 3) : { type: 'IssueCommentEvent', created_at: ago(i / 3), repo: { name: 'x/y' } }));
  const u = { created_at: ago(5500), followers: 40000 };
  const r = run(u, repos, events);
  assert.equal(r.stage.name, 'Dragonite');
  assert.ok(r.level >= 85, `level ${r.level}`);
  assert.equal(run(u, repos.map((x) => ({ ...x, topics: ['machine-learning'] })), events).stage.name, 'Mewtwo');
});

test('worked example: quiet veteran is Snorlax and keeps its earned level', () => {
  const r = run({ created_at: ago(4000) }, many(30, () => repo({ stargazers_count: 40, pushed_at: ago(400), created_at: ago(2000) })), []);
  assert.equal(r.stage.name, 'Snorlax');
  assert.ok(r.level > 30, `level ${r.level}`);
});

test('silence followed by a flood of pushes is the Gastly line', () => {
  const r = run({}, many(5, () => repo()), many(20, (i) => push(3 + i / 100)));
  assert.equal(r.family, 'gastly');
  assert.equal(r.nature, 'Naughty');
});

test('forking everything earns Ditto, never impact', () => {
  const r = run({}, [repo(), repo(), ...many(20, () => repo({ fork: true, stargazers_count: 9000, forks_count: 9000 }))], [push(3)]);
  assert.equal(r.family, 'ditto');
  assert.equal(r.signals.stars, 0);
});

test('empty repos do not count, and archived stars count half', () => {
  const s = readSignals({ user: user(), repos: [repo({ size: 0, stargazers_count: 50 }), repo({ archived: true, stargazers_count: 50 })], events: [] }, NOW);
  assert.equal(s.ownRead, 1);
  assert.equal(s.stars, 25);
});

test('commits per push are capped at 10 when GitHub supplies them', () => {
  const s = readSignals({ user: user(), repos: [], events: [{ ...push(1), payload: { size: 500 } }] }, NOW);
  assert.equal(s.peakDay, 10);
});

test('an account with nothing public still gets a card', () => {
  for (const age of [1, 80, 200, 3000]) {
    const r = run({ created_at: ago(age), followers: 0, following: 0 }, [], []);
    assert.equal(r.receipts.length, 3);
    assert.ok(r.level >= 5 && r.level <= 100);
    assert.ok(Object.values(r.stats).every((v) => v >= 0 && v <= 100));
  }
});

test('same input gives the same result', () => {
  const go = () => run({}, many(12, (i) => repo({ language: i % 2 ? 'Go' : 'PHP' })), many(10, (i) => push(i * 2)));
  assert.deepEqual(go(), go());
});

test('level stays within 5 to 100', () => {
  const s = readSignals({ user: user({ created_at: ago(9000), public_repos: 9000 }), repos: many(100, () => repo({ stargazers_count: 1e6 })), events: many(100, (i) => push(i / 100)) }, NOW);
  assert.ok(levelOf(s).level <= 100);
});

test('shiny ignores case and lands near 1 in 256', () => {
  assert.equal(isShiny('SomeOne'), isShiny('someone'));
  const n = many(51200, (i) => `user${i}`).filter(isShiny).length;
  assert.ok(n > 140 && n < 260, `${n} shinies`);
});

test('stages are in order and every family explains itself', () => {
  for (const f of Object.values(FAMILIES)) {
    assert.ok(f.earned && f.ability);
    assert.deepEqual(f.stages.map((s) => s[0]), f.stages.map((s) => s[0]).toSorted((a, b) => a - b));
  }
});

test('usernames are read from handles and URLs, and junk is refused', () => {
  assert.equal(parseUsername(' @octocat '), 'octocat');
  assert.equal(parseUsername('https://github.com/octocat/repo?x=1'), 'octocat');
  for (const bad of ['', 'a b', '-x', 'x'.repeat(40), '<b>']) assert.equal(parseUsername(bad), null);
});

test('receipts never claim more days than the 100-event page covers', () => {
  const r = run({}, many(5, () => repo()), many(100, (i) => push(i / 60)));
  assert.ok(r.receipts.some((x) => x.startsWith('100+ public events in ')), r.receipts.join('; '));
  assert.ok(!r.receipts.some((x) => x.includes('of the last')));
});

test('time before the account existed is not a silence', () => {
  assert.equal(run({ created_at: ago(1) }, [], many(8, () => push(0.1))).signals.burst, 0);
});

test('a brand-new account is not promised a quick evolution', () => {
  assert.match(run({ created_at: ago(1) }, [repo({ created_at: ago(1), pushed_at: ago(0.5) })], [push(0.5)]).next, /Activity alone won't cover it/);
});

test('every family has a demo that really earns it', () => {
  assert.deepEqual([...DEMOS].sort(), Object.keys(FAMILIES).sort());
  for (const family of DEMOS) {
    // Different times of day must not change the outcome.
    for (const now of [NOW, NOW + 11 * 36e5, NOW - 11.9 * 36e5]) {
      const r = assign(demoProfile(family, now), now);
      assert.equal(r.family, family, `${family} demo gave ${r.family}: ${JSON.stringify(r.scores.slice(0, 3))}`);
      assert.equal(r.receipts.length, 3);
    }
  }
  assert.equal(parseUsername(demoProfile('eevee').user.login), null);
});

test('every stat has an explanation', () => {
  const r = run({}, [repo()], [push(1)]);
  for (const yearOnly of [true, false]) assert.deepEqual(Object.keys(statMeanings(yearOnly)), Object.keys(r.stats));
});

test('Defense builds up as repos are kept going, not only after a full year', () => {
  const at = Date.parse('2026-12-23T00:00:00Z');
  const repo = (created, pushed, o = {}) => ({ name: 'r', fork: false, size: 5, archived: false, stargazers_count: 0, forks_count: 0, language: 'Go', topics: [], created_at: created, pushed_at: pushed, ...o });
  const defense = (repos) => assign({ user: { login: 'someone', followers: 0, following: 0, public_repos: repos.length, created_at: '2015-01-01T00:00:00Z' }, repos, events: [] }, at).stats.Defense;
  const weekend = repo('2026-12-01T00:00:00Z', '2026-12-03T00:00:00Z');
  const months = repo('2026-06-01T00:00:00Z', '2026-12-20T00:00:00Z');
  const years = repo('2021-01-01T00:00:00Z', '2026-12-20T00:00:00Z');
  assert.equal(defense([weekend]), 0);
  assert.ok(defense([months]) > 0);
  assert.ok(defense([years]) > defense([months]));
  assert.ok(defense([months, months, months]) > defense([months]));
  assert.equal(defense([repo('2021-01-01T00:00:00Z', '2026-12-20T00:00:00Z', { archived: true })]), 0);
  assert.equal(defense(Array(20).fill(years)), 85); // the last 15 points are for recent releases
});
