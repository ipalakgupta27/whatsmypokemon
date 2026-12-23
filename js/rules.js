// Assignment rules v1. Pure functions: same data and same clock give the same result.
import { FAMILIES } from './species.js';

const DAY = 864e5;
export const EVENT_WINDOW = 30; // GitHub's public events only reach back 30 days
const PAGE = 100;

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const sum = (xs, f = (x) => x) => xs.reduce((a, x) => a + f(x), 0);
const share = (n, total) => (total ? n / total : 0);
const logN = (x, full) => clamp(Math.log1p(x) / Math.log1p(full));
const utcDay = (t) => Math.floor(new Date(t).getTime() / DAY);

const set = (s) => new Set(s.split(','));
const LANGS = {
  frontend: set('JavaScript,TypeScript,CSS,SCSS,Less,HTML,Vue,Svelte,Astro,Swift,Dart,Objective-C'),
  systems: set('Rust,C,C++,Zig,Assembly,Nim'),
  backend: set('Go,Java,PHP,Ruby,Kotlin,C#,Elixir,Erlang,Scala,Clojure,Perl,Shell,HCL,Dockerfile,Nix,Blade,PLpgSQL'),
  data: set('Python,Jupyter Notebook,R,Julia,MATLAB'),
};
const UI_LANGS = set('CSS,SCSS,Less,HTML,Vue,Svelte,Astro');
const WRITING_LANGS = set('Markdown,MDX,TeX,Typst');
const words = (s) => new RegExp(`(^|[^a-z0-9])(${s})(?=$|[^a-z0-9])`, 'i');
const TOPICS = {
  ai: words('ai|ml|llms?|gpts?|nlp|rag|machine[- ]learning|deep[- ]learning|neural|transformers?|pytorch|tensorflow|openai|claude|anthropic|data[- ]science|datasets?|diffusion'),
  design: words('design|design[- ]system|ui|ux|css|tailwind|tailwindcss|animation|figma|icons?|theme|components'),
  docs: words('docs|documentation|blog|notes|awesome|tutorials?|book|writing|guide|cheatsheet|til|zine'),
  product: words('saas|startup|product|indie|launch|app|platform|dashboard|marketplace'),
  bots: words('bots?|automation|actions?|workflow|cli|tooling|scraper|agents?|cron|plugin'),
};

export function hash(str) { // FNV-1a
  let h = 0x811c9dc5;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}
export const isShiny = (login) => hash(login.toLowerCase()) % 256 === 0;

// `opts.yearOnly` scores a year on that year alone: no account-age bonus, nothing carried from earlier years.
// `opts.span` reads a whole year instead of the last 30 days: the days it covers, with `events`
// holding one synthetic push per active day. A year needs gentler thresholds than a month.
export function readSignals({ user, repos, events }, now = Date.now(), opts = {}) {
  const span = opts.span ?? null;
  const yearOnly = Boolean(opts.yearOnly);
  const rateFull = opts.rateFull ?? 2 / 3; // share of days that counts as "active most days"
  const window30 = span ?? EVENT_WINDOW;
  const login = user.login.toLowerCase();
  const today = utcDay(now);
  const daysAgo = (t) => Math.max(0, (now - new Date(t).getTime()) / DAY);
  const ageDays = daysAgo(user.created_at);

  const own = repos.filter((r) => !r.fork && r.size > 0);
  const forks = repos.filter((r) => r.fork);
  const weight = (r) => (r.archived ? 0.5 : 1);
  // Only 100 repos are read, so scale the count up for prolific accounts.
  const scale = repos.length >= PAGE ? Math.max(1, user.public_repos / repos.length) : 1;
  const ownCount = Math.round(own.length * scale);

  const stars = sum(own, (r) => r.stargazers_count * weight(r));
  const forked = sum(own, (r) => r.forks_count * weight(r));

  // --- recent form ---
  const recent = events.filter((e) => daysAgo(e.created_at) <= window30);
  const paged = !span && events.length >= PAGE;
  // A full page may cover only a few days, so measure against the days it covers.
  const oldest = recent.length ? Math.max(...recent.map((e) => today - utcDay(e.created_at) + 1)) : 0;
  const window = span ?? (paged ? clamp(oldest, 7, EVENT_WINDOW) : EVENT_WINDOW);
  const covered = span ?? (paged ? Math.max(1, oldest) : EVENT_WINDOW); // what the receipts may claim
  const perDay = new Map();
  let pushes = 0;
  for (const e of recent) {
    const d = utcDay(e.created_at);
    if (!perDay.has(d)) perDay.set(d, 0);
    if (e.type === 'PushEvent') {
      pushes++;
      // GitHub dropped commit counts from this payload; use them only if present, capped at 10.
      const commits = e.payload?.distinct_size ?? e.payload?.size ?? e.payload?.commits?.length;
      perDay.set(d, perDay.get(d) + clamp(commits ?? 1, 1, 10));
    }
  }
  const activeDays = Math.min(perDay.size, window);
  const pushWork = sum([...perDay.values()]);
  const peakDay = Math.max(0, ...perDay.values());

  // Repo dates reach further back than events, but show only each repo's latest push.
  // A repo whose last push is after the year being read (`clipped`) says nothing about when in that year it was active.
  const repoDates = own.flatMap((r) => [r.created_at, r.clipped ? null : r.pushed_at])
    .concat(forks.filter((r) => !r.clipped && new Date(r.pushed_at) > new Date(r.created_at)).map((r) => r.pushed_at))
    .filter(Boolean);
  const touched = [...repoDates, ...events.map((e) => e.created_at)];
  const days90 = new Set(touched.filter((t) => daysAgo(t) <= 90).map(utcDay)).size;
  const idleDays = touched.length ? Math.min(...touched.map(daysAgo)) : null;
  const recency = idleDays === null ? 0 : Math.exp(-idleDays / 30);
  const rate = activeDays / window;
  // A year is judged on how many of its days were active, not on how it ended.
  const frequency = yearOnly ? clamp(rate / rateFull) : clamp(Math.max(rate / rateFull, days90 / 60));
  const consistency = yearOnly ? frequency : 0.85 * frequency + 0.15 * recency;

  // Longest silence inside the window that ended in activity.
  let gap = 0, burstDay = 0;
  if (!paged) {
    let previous = Math.max(today - window30, utcDay(user.created_at));
    for (const d of [...perDay.keys()].sort((a, b) => a - b)) {
      if (d - previous - 1 > gap) {
        gap = d - previous - 1;
        burstDay = Math.max(...[0, 1, 2].map((i) => perDay.get(d + i) ?? 0));
      }
      previous = d;
    }
  }
  const burst = burstDay >= (opts.burstMin ?? 4) ? clamp(gap / (opts.gapFull ?? 16)) * clamp(burstDay / 12) : 0;

  // --- languages and topics ---
  const langs = new Map();
  for (const r of own) if (r.language) langs.set(r.language, (langs.get(r.language) ?? 0) + 1);
  const topLangs = [...langs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const langRepos = sum(topLangs, ([, n]) => n);
  const countIn = (group) => sum(topLangs, ([l, n]) => (group.has(l) ? n : 0));
  const mix = Object.fromEntries(Object.entries(LANGS).map(([k, g]) => [k, { n: countIn(g), share: share(countIn(g), langRepos) }]));
  const breadthLangs = sum(topLangs, ([l]) => (l === 'HTML' || l === 'CSS' ? 0.5 : 1));
  const about = (r) => [r.name.replace(/_/g, '-'), r.description ?? '', ...(r.topics ?? [])].join(' ');
  const matching = (test) => own.filter(test).length;
  const topicCounts = Object.fromEntries(Object.entries(TOPICS).map(([k, re]) => [k, matching((r) => re.test(about(r)))]));
  const aiRepos = own.filter((r) => TOPICS.ai.test(about(r)) || r.language === 'Jupyter Notebook');
  const starsOf = (rs) => sum(rs, (r) => r.stargazers_count * weight(r));
  const topics = new Map();
  for (const r of own) for (const t of r.topics ?? []) topics.set(t, (topics.get(t) ?? 0) + 1);

  // --- depth ---
  const years = (a, b) => (new Date(b) - new Date(a)) / DAY / 365.25;
  const maintained = own.filter((r) => !r.archived && daysAgo(r.pushed_at) <= 365 && years(r.created_at, r.pushed_at) >= 1);
  const maintainedYears = maintained.length ? sum(maintained, (r) => years(r.created_at, r.pushed_at)) / maintained.length : 0;
  const maintainedShare = share(maintained.length, own.length);
  const depth = maintained.length
    ? 0.45 * clamp(maintainedYears / 5) + 0.3 * clamp(1 - (ownCount - 6) / 34) + 0.25 * clamp(maintainedShare / 0.5) : 0;

  // Upkeep, for the Defense stat: repos still being worked on after their first month, counting for more
  // the longer they have lasted and fully at a year. (The family rules above keep their stricter one-year bar.)
  const lived = own.filter((r) => !r.archived && daysAgo(r.pushed_at) <= 365).map((r) => years(r.created_at, r.pushed_at));
  const kept = sum(lived, (y) => clamp((12 * y - 1) / 11));
  const longestKept = kept ? Math.max(...lived) : 0;

  // --- community ---
  const elsewhere = (e) => e.repo?.name.split('/')[0].toLowerCase() !== login;
  // A yearly read of the current year still looks at the real last 30 days for people-work.
  const comm = opts.real ? opts.real.filter((e) => daysAgo(e.created_at) <= EVENT_WINDOW) : recent;
  const externalPRs = comm.filter((e) => e.type === 'PullRequestEvent' && elsewhere(e)).length;
  const help = comm.filter((e) => ['PullRequestReviewEvent', 'PullRequestReviewCommentEvent', 'IssueCommentEvent', 'CommitCommentEvent'].includes(e.type)).length;
  const releases = comm.filter((e) => e.type === 'ReleaseEvent').length;
  const explores = comm.filter((e) => ['ForkEvent', 'WatchEvent'].includes(e.type)).length;

  return {
    login, ageDays, ageYears: ageDays / 365.25, followers: user.followers, following: user.following,
    ownRead: own.length, ownCount, forkRepos: forks.length, reposRead: repos.length, publicRepos: user.public_repos,
    truncated: user.public_repos > repos.length,
    stars, forked, starCount: sum(own, (r) => r.stargazers_count), forkCount: sum(own, (r) => r.forks_count),
    yearOnly, hasCommunity: Boolean(opts.real), commBase: comm.length, past: Boolean(opts.label && !opts.current), rateFull, label: opts.label ?? null, total: opts.total ?? null,
    eventCount: recent.length, window, covered, activeDays, rate, pushes, pushesPerWeek: (pushWork / window) * 7, peakDay,
    idleDays, recency, frequency, consistency, gap, burstDay, burst,
    topLangs, langRepos, mix, ui: countIn(UI_LANGS), breadthLangs, topicCounts, topics,
    writing: matching((r) => TOPICS.docs.test(about(r)) || WRITING_LANGS.has(r.language)),
    aiCount: aiRepos.length, // Needs both reach and breadth, so one popular AI repo among fifty others isn't enough.
    aiStrength: Math.min(Math.max(share(aiRepos.length, own.length), share(starsOf(aiRepos), stars)), 2.5 * share(aiRepos.length, own.length)),
    homepages: matching((r) => r.homepage), described: matching((r) => r.description),
    newThisYear: matching((r) => daysAgo(r.created_at) <= 365),
    maintained: maintained.length, maintainedYears, maintainedShare, depth, kept, longestKept,
    externalPRs, help, releases, explores,
  };
}

// The first year ramps up, so a brand-new account starts around Lv. 5 to 12.
const historyOf = (s) => 0.4 + 0.6 * clamp(s.ageDays / 365);

function yearLevel(s) {
  const parts = {
    impact: clamp(Math.log10(1 + s.stars + 2 * s.forked) / 4),
    shipping: 0.6 * logN(s.ownCount, 20) + 0.4 * logN(s.pushesPerWeek, 40),
    consistency: s.consistency,
    longevity: 0,
    community: logN(s.externalPRs + s.help, 30),
  };
  // Past years can't see reviews or comments, so their weight goes to shipping and consistency.
  const w = s.hasCommunity ? [0.25, 0.3, 0.35, 0.1] : [0.3, 0.35, 0.35, 0];
  const score = w[0] * parts.impact + w[1] * parts.shipping + w[2] * parts.consistency + w[3] * parts.community;
  return { level: Math.round(5 + 95 * score), parts };
}

export function levelOf(s) {
  if (s.yearOnly) return yearLevel(s);
  const history = historyOf(s);
  const parts = {
    impact: clamp(Math.log10(1 + s.stars + 2 * s.forked) / 5),
    shipping: history * (0.6 * logN(s.ownCount, 100) + 0.4 * logN(s.pushesPerWeek, 40)),
    consistency: history * s.consistency,
    longevity: clamp(s.ageYears / 10),
    community: logN(s.externalPRs + s.help, 30),
  };
  const score = 0.3 * parts.impact + 0.25 * parts.shipping + 0.2 * parts.consistency + 0.15 * parts.longevity + 0.1 * parts.community;
  return { level: Math.round(5 + 95 * score), parts };
}

export function familyScores(s, parts) {
  const ev = Math.max(s.commBase, 12);     // small samples cannot claim a high share
  const repos = Math.max(s.ownRead, 4);
  const langs = Math.max(s.langRepos, 4);
  const of = (n) => clamp(n / repos);
  const raw = {
    pikachu: 0.5 * s.frequency + 0.25 * s.frequency * clamp(s.pushesPerWeek / 20) + 0.1 * s.recency - (s.burst > 0.5 ? 0.2 : 0),
    eevee: 0.35 * clamp(s.breadthLangs / 7) + 0.3 * clamp(s.ownCount / 40) + 0.2 * clamp(s.newThisYear / 10),
    bulbasaur: 0.88 * s.depth,
    charmander: 0.95 * clamp(parts.impact / 0.8) * (0.8 + 0.2 * parts.shipping),
    squirtle: 0.72 * (s.mix.backend.n / langs) + 0.18 * clamp(s.maintainedShare / 0.5),
    abra: 0.5 * (s.mix.data.n / langs) + 0.55 * clamp(of(s.aiCount) / 0.6),
    gastly: 0.95 * s.burst,
    happiny: 0.95 * clamp(s.help / ev / 0.6),
    togepi: 0.8 * clamp(s.externalPRs / ev / 0.4) + (s.ageYears < 3 && s.externalPRs ? 0.1 : 0),
    ditto: 0.85 * clamp((s.forkRepos / Math.max(s.reposRead, 5) - 0.35) / 0.4) + 0.05 * clamp(s.explores / 10) + 0.05 * logN(s.following, 200),
    porygon: s.topicCounts.bots ? 0.6 * clamp(of(s.topicCounts.bots) / 0.5) + 0.25 * clamp(s.breadthLangs / 6) : 0,
    beldum: 0.88 * (s.mix.systems.n / langs),
    ralts: 0.6 * clamp(s.ui / langs / 0.7) + 0.3 * clamp(of(s.topicCounts.design) / 0.4),
    meowth: 0.6 * clamp(of(s.homepages) / 0.6) + 0.2 * clamp(of(s.topicCounts.product) / 0.4) + 0.08 * of(s.described),
    smeargle: 0.88 * clamp(of(s.writing) / 0.6),
  };
  return Object.entries(raw)
    .map(([family, x]) => ({ family, score: Math.round(clamp(x) * 1000) / 10 }))
    .sort((a, b) => b.score - a.score || a.family.localeCompare(b.family));
}

function eeveeBranch(s) {
  const signals = {
    frontend: s.mix.frontend.share, data: Math.max(s.mix.data.share, s.aiStrength * 0.8), systems: s.mix.systems.share,
    backend: s.mix.backend.share, product: 0.8 * share(s.homepages, s.ownRead),
    community: Math.max(0.8 * share(s.writing, s.ownRead), 0.8 * share(s.help + s.externalPRs, Math.max(s.commBase, 12))),
    burst: 0.9 * s.burst, depth: 0.6 * s.depth,
  };
  return Object.entries(signals).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

function chooseFamily(s, level, parts) {
  if (s.stars >= 10000 || s.followers >= 5000) {
    if (s.aiStrength >= 0.4) return { gate: 'legendary', family: 'mewtwo' };
    if (s.ageYears >= 8) return { gate: 'legendary', family: 'dratini' };
  }
  // A year of its own: dormant means a veteran who barely showed up that year, and "new" means the account's first year.
  const dormant = s.yearOnly ? s.ageDays > 365 && s.activeDays < Math.max(3, s.window * 0.03) : s.ageDays > 365 && (s.idleDays === null || s.idleDays >= 180);
  if (dormant) return { gate: 'dormant', family: 'snorlax' };
  const fresh = s.yearOnly ? s.ageDays < 90 || (s.ageDays < 365 && s.ownRead < 3 && s.forkRepos < 5 && level < 30) : s.ageDays < 90 || (s.ownRead < 3 && s.forkRepos < 5 && level < 30);
  if (fresh) {
    const family = s.rate >= 0.5 ? 'pikachu' : s.activeDays >= 4 && s.gap < 14 ? 'caterpie' : 'magikarp';
    return { gate: 'new-trainer', family };
  }
  const scores = familyScores(s, parts);
  const [first, second] = scores;
  if (s.yearOnly && first.score < 8) return { gate: 'sporadic', family: 'magikarp' }; // too little to read a trait from
  return { gate: 'archetype', family: first.family, scores, second: first.score - second.score <= 5 ? second.family : null };
}

function stageOf(family, level, s) {
  const f = FAMILIES[family];
  if (f.branchAt && level >= f.branchAt) {
    const branch = eeveeBranch(s);
    const [id, name, types, why] = f.branches[branch];
    return { id, name, types, index: 1, branch, branchWhy: why, nextAt: null };
  }
  const index = f.stages.findLastIndex(([at]) => level >= at);
  const [, id, name, types] = f.stages[index];
  return { id, name, types, index, nextAt: f.stages[index + 1]?.[0] ?? f.branchAt ?? null, nextName: f.stages[index + 1]?.[2] ?? null };
}

function nextEvolution(stage, family, level, s) {
  if (!stage.nextAt) {
    const f = FAMILIES[family];
    return f.stages.length === 1 && !f.branchAt ? `${stage.name} doesn't evolve, but its level still rises.` : `${stage.name} is fully evolved. Its level still rises.`;
  }
  const levels = stage.nextAt - level;
  const target = stage.nextName ?? 'a branch chosen by your strongest signal';
  const head = `${levels} level${levels === 1 ? '' : 's'} to ${target}.`;
  const headroom = 19 * historyOf(s) * (1 - s.consistency); // consistency is worth 20% of 95 levels
  if (headroom >= levels) {
    const weeks = Math.ceil(levels / (4 * historyOf(s))); // five active days in 30 add about 4 levels
    return `${head} Keep shipping: roughly ${weeks === 1 ? 'one active week' : `${weeks} active weeks`} away.`;
  }
  return `${head} Activity alone won't cover it: new repos, stars and time will.`;
}

function natureOf(s) {
  const social = share(s.help + s.externalPRs, s.commBase);
  if (s.eventCount < 3 && (s.idleDays === null || s.idleDays > 30)) return ['Timid', 'little public activity to see right now'];
  if (s.burst >= 0.5) return ['Naughty', 'disappears, then returns all at once'];
  if (s.commBase >= 10 && social >= 0.4) return ['Gentle', 'spends much of its time helping others'];
  if (s.peakDay >= 12 && s.rate < 0.5) return ['Adamant', 'ships in concentrated bursts'];
  if (s.rate >= 0.5 && s.pushes >= 10) return ['Jolly', 'pushes little and often'];
  if (s.newThisYear >= 8) return ['Bold', 'keeps launching new repos'];
  if (s.ownRead <= 8) return ['Quiet', 'keeps to a few repos'];
  return ['Calm', 'works at a steady pace'];
}

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const plural = (n, one, many = `${one}s`) => `${fmt(n)} ${Math.round(n) === 1 ? one : many}`;
export function ageText(days) {
  if (days < 60) return plural(Math.floor(days), 'day');
  if (days < 730) return plural(Math.floor(days / 30.44), 'month');
  return plural(Math.floor(days / 365.25), 'year');
}

function receiptsFor(family, s) {
  const group = (k, label) => s.mix[k].n && `${fmt(s.mix[k].n)} of ${plural(s.langRepos, 'repo')} in ${label}`;
  const topic = (n, label) => n && `${fmt(n)} of ${plural(s.ownRead, 'original repo')} ${label}`;
  const r = {
    active: s.activeDays && (s.label ? `Active on ${plural(s.activeDays, 'day')} in ${s.label}` : `${s.covered < 7 ? `100+ public events in ${plural(s.covered, 'day')}` : `Active on ${fmt(s.activeDays)} of the last ${s.covered} days`}`),
    pushes: s.pushes && (s.label ? `${plural(s.total ?? s.pushes, 'public contribution')} in ${s.label}` : `${plural(s.pushes, 'public push', 'public pushes')} in the last ${plural(s.covered, 'day')}`),
    repos: s.label && s.yearOnly ? `${plural(s.publicRepos, 'repo')} worked on in ${s.label}` : `${plural(s.publicRepos, 'public repo')}`,
    langs: s.topLangs.length && `${plural(s.topLangs.length, 'language')} across original repos`,
    topLang: s.topLangs.length && (s.topLangs[0][1] >= s.langRepos ? `${s.topLangs[0][0]} specialist energy` : `${Math.round(100 * share(s.topLangs[0][1], s.langRepos))}% of repos are mainly ${s.topLangs[0][0]}`),
    fresh: s.newThisYear && `${plural(s.newThisYear, 'new repo')} ${s.label ? `in ${s.label}` : 'in the last year'}`,
    stars: s.starCount && `${plural(s.starCount, 'star')} on original repos`,
    forked: s.forkCount && `Original repos forked ${plural(s.forkCount, 'time')}`,
    followers: s.followers && plural(s.followers, 'follower'),
    age: s.ageDays < 1 ? (s.past ? 'Account created that day' : 'Account created today') : `Account ${s.past ? `was ${ageText(s.ageDays)} old by the end of ${s.label}` : `is ${ageText(s.ageDays)} old`}`,
    maintained: s.maintained && `${plural(s.maintained, 'repo')} kept up for ${s.maintainedYears.toFixed(1)} years on average`,
    backend: group('backend', 'backend languages'), data: group('data', 'Python, Jupyter or R'), systems: group('systems', 'systems languages'),
    ui: s.ui && `${fmt(s.ui)} of ${plural(s.langRepos, 'repo')} mainly CSS, HTML or a UI framework`,
    ai: topic(s.aiCount, 'about AI, ML or data'), bots: topic(s.topicCounts.bots, 'about bots, automation or tooling'),
    design: topic(s.topicCounts.design, 'about design or UI'), writing: topic(s.writing, 'for docs, notes or writing'),
    home: topic(s.homepages, 'with a live homepage'), product: topic(s.topicCounts.product, 'describing a product or app'),
    gap: s.gap && `Silent for ${plural(s.gap, 'day')}, then back`,
    peak: s.burstDay && `${plural(s.burstDay, 'push', 'pushes')} in one day after the silence`,
    help: s.help && `${plural(s.help, 'review or comment', 'reviews and comments')} in the last ${plural(s.covered, 'day')}`,
    prs: s.externalPRs && `${plural(s.externalPRs, 'pull request event')} on other people's repos`,
    forks: s.forkRepos && `${fmt(s.forkRepos)} of ${plural(s.reposRead, 'repo')} are forks`,
    idle: s.idleDays === null ? 'No public activity found' : s.past ? `Last public activity ${plural(s.idleDays, 'day')} before the end of ${s.label}` : `Last public activity ${s.idleDays < 1 ? 'today' : `${plural(s.idleDays, 'day')} ago`}`,
  };
  const wanted = {
    pikachu: ['active', 'pushes', 'topLang'], eevee: ['langs', 'fresh', 'repos'], bulbasaur: ['maintained', 'repos', 'age'],
    charmander: ['stars', 'forked', 'followers'], squirtle: ['backend', 'maintained', 'topLang'], abra: ['data', 'ai', 'topLang'],
    gastly: ['gap', 'peak', 'active'], happiny: ['help', 'prs', 'active'], togepi: ['prs', 'help', 'age'],
    ditto: ['forks', 'topLang', 'langs'], porygon: ['bots', 'langs', 'pushes'], beldum: ['systems', 'topLang', 'active'],
    ralts: ['ui', 'design', 'topLang'], meowth: ['home', 'product', 'fresh'], smeargle: ['writing', 'repos', 'active'],
    caterpie: ['age', 'active', 'repos'], magikarp: ['age', 'active', 'repos'], snorlax: ['idle', 'age', 'stars'],
    dratini: ['stars', 'followers', 'age'], mewtwo: ['stars', 'followers', 'ai'],
  }[family];
  return [...new Set([...wanted, 'active', 'age', 'repos', 'topLang', 'idle'])].map((k) => r[k]).filter(Boolean).slice(0, 3);
}

function movesFor(s) {
  const moves = s.topLangs.slice(0, 4).map(([name, n]) => ({ name, detail: plural(n, 'repo') }));
  const seen = new Set(moves.map((m) => m.name.toLowerCase()));
  for (const [name, n] of [...s.topics].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    if (moves.length >= 4) break;
    if (!seen.has(name)) moves.push({ name, detail: plural(n, 'repo') });
  }
  return moves;
}

// What each stat measures, in plain words. Keep in step with `stats` in assign().
export const statMeanings = (yearOnly) => ({
  HP: yearOnly ? 'Staying power: how many days you were active this year.' : 'Staying power: how old your account is, and how often you\'re active.',
  Attack: `Output: how many repos you ${yearOnly ? 'worked on this year' : 'have'}, and how much you push.`,
  Defense: 'Upkeep: repos you\'re still working on more than a month after starting them, how long they\'ve lasted, and recent releases.',
  'Sp. Atk': yearOnly ? 'Reach: stars and forks on repos you made this year.' : 'Reach: stars and forks on your repos, plus your followers.',
  'Sp. Def': 'Teamwork: reviews, comments and pull requests to other people\'s repos in the last 30 days.',
  Speed: 'Momentum: how recently you were active, and on how many days.',
});

export const band = (v) => (v >= 67 ? 'high' : v >= 34 ? 'mid' : 'low');

export const statsCaption = (r) => `Stats out of 100, from ${r.year && r.year !== new Date().getFullYear() ? `${r.year}'s` : r.year ? "this year's" : 'your'} public GitHub.`;

export const basisLine = (r) => (r.demo ? 'Demo card with a made-up profile.' : `Based on ${r.year ? `${r.year} ` : ''}public GitHub activity.`);

// The receipt with the biggest count goes first, as the headline. Years and percentages aren't counts.
export function heroFirst(receipts) {
  const size = (line) => Math.max(0, ...(line.replace(/\b(19|20)\d\d\b(?! (public|repos?|stars?|pushes))|\d+%/g, '').match(/\d[\d,]*/g) ?? []).map((n) => Number(n.replaceAll(',', ''))));
  const best = receipts.reduce((a, b) => (size(b) > size(a) ? b : a), receipts[0]);
  return best && size(best) > 0 ? [best, ...receipts.filter((x) => x !== best)] : receipts;
}

// `opts.minLevel` keeps a yearly card from ever dropping below the year before.
export function assign(data, now = Date.now(), opts = {}) {
  const s = readSignals(data, now, opts);
  const { level: raw, parts } = levelOf(s);
  const level = Math.max(raw, opts.minLevel ?? 0);
  const { gate, family, scores = [], second = null } = chooseFamily(s, level, parts);
  const stage = stageOf(family, level, s);
  const [nature, natureWhy] = natureOf(s);
  const pct = (x) => Math.round(100 * clamp(x));
  return {
    login: data.user.login, name: data.user.name, family, gate, level, stage, scores,
    second: second && { family: second, label: FAMILIES[second].label },
    shiny: isShiny(data.user.login), rarity: FAMILIES[family].rarity ?? 'Common',
    stats: {
      HP: pct(s.yearOnly ? s.consistency : 0.5 * parts.longevity + 0.5 * s.consistency),
      Attack: pct(parts.shipping),
      Defense: pct(0.6 * clamp(s.kept / 6) + 0.25 * clamp(s.longestKept / 4) + 0.15 * clamp(s.releases / 4)),
      'Sp. Atk': pct(0.75 * parts.impact + 0.25 * logN(s.followers, 10000)),
      'Sp. Def': pct(parts.community),
      Speed: pct(0.5 * s.recency + 0.5 * clamp(s.rate / s.rateFull)),
    },
    nature, natureWhy, ability: FAMILIES[family].ability, moves: movesFor(s), receipts: receiptsFor(family, s),
    next: nextEvolution(stage, family, level, s), topLanguage: s.topLangs[0]?.[0] ?? null, truncated: s.truncated, signals: s,
  };
}
