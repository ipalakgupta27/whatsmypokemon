// Made-up profiles, one per family. They go through the real rules and use no GitHub calls.
// GitHub usernames can't contain underscores, so this can never be a real person.
const LOGIN = 'demo_trainer';
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

function build(now, { age, followers = 12, following = 20, repos = [], forks = 0, events = [] }) {
  const ago = (d) => new Date(now - Math.min(d, age) * 864e5).toISOString();
  const repo = ({ born = age * 0.6, pushed = 5, stars = 0, forked = 0, lang = 'TypeScript', ...rest }, i) => ({
    name: `project-${i + 1}`, description: null, fork: false, size: 100, archived: false, topics: [], homepage: null,
    language: lang, stargazers_count: stars, forks_count: forked, created_at: ago(born), pushed_at: ago(Math.min(pushed, born)), ...rest,
  });
  const all = [...repos.map(repo), ...many(forks, (i) => repo({ fork: true, born: 200 + i * 9, pushed: 200 + i * 9 }, i + 500))];
  return {
    at: now, demo: true,
    user: { login: LOGIN, name: null, created_at: ago(age), followers, following, public_repos: all.length },
    repos: all,
    events: events.map(([day, type = 'Push', where = `${LOGIN}/project-1`]) => ({ type: `${type}Event`, created_at: ago(day), repo: { name: where }, payload: {} })),
  };
}

const pushes = (...days) => days.map((d) => [d]);
const cycle = (list, i) => list[i % list.length];
const UPSTREAM = 'some-org/library';

const PROFILES = {
  pikachu: { age: 1300, followers: 40, repos: many(9, (i) => ({ lang: cycle(['TypeScript', 'TypeScript', 'JavaScript'], i), stars: 3, pushed: i * 9 })), events: pushes(...many(75, (i) => i * 0.38)) },
  eevee: { age: 1800, followers: 45, repos: many(38, (i) => ({ lang: cycle(['TypeScript', 'Vue', 'JavaScript', 'Python', 'Go', 'CSS', 'Rust', 'TypeScript', 'Ruby'], i), stars: 2, born: 12 + i * 32, pushed: 6 + i * 31 })), events: pushes(1, 4, 9, 9.1, 15, 22) },
  bulbasaur: { age: 3600, followers: 60, repos: many(4, (i) => ({ lang: cycle(['Swift', 'TypeScript', 'Python', 'Go'], i), stars: 12, forked: 2, born: 2900 - i * 200, pushed: 4 + i * 20 })), events: pushes(4, 11, 19, 27) },
  charmander: { age: 2600, followers: 900, repos: many(16, (i) => ({ lang: cycle(['TypeScript', 'JavaScript', 'Go', 'Python'], i), stars: i < 3 ? 1400 : 25, forked: i < 3 ? 160 : 3, born: 1900 - i * 90, pushed: 2 + i * 45 })), events: pushes(1, 1.1, 3, 6, 6.1, 10, 14, 20) },
  squirtle: { age: 2900, followers: 50, repos: many(14, (i) => ({ lang: cycle(['Go', 'PHP', 'Java', 'Ruby'], i), stars: 6, forked: 1, born: 1800 - i * 60, pushed: 3 + i * 40 })), events: pushes(2, 5, 5.1, 12, 18, 25) },
  abra: { age: 1700, followers: 70, repos: many(12, (i) => ({ lang: cycle(['Python', 'Jupyter Notebook', 'Python'], i), topics: i % 3 ? ['machine-learning', 'pytorch'] : ['data-science'], stars: 18, forked: 3, born: 900 - i * 60, pushed: 4 + i * 30 })), events: pushes(2, 3, 8, 13, 13.1, 20) },
  gastly: { age: 1900, followers: 35, repos: many(10, (i) => ({ lang: cycle(['Rust', 'TypeScript', 'Python'], i), stars: 14, forked: 2, born: 1400 - i * 100, pushed: 1 + i * 70 })), events: pushes(...many(40, (i) => 1.2 + i * 0.02)) },
  happiny: { age: 2500, followers: 150, repos: many(8, (i) => ({ lang: cycle(['TypeScript', 'Python'], i), stars: 20, forked: 4, born: 1500, pushed: 5 + i * 50 })), events: many(48, (i) => [i * 0.6, cycle(['IssueComment', 'PullRequestReview', 'IssueComment', 'Push'], i), UPSTREAM]) },
  togepi: { age: 900, followers: 30, repos: many(6, (i) => ({ lang: cycle(['TypeScript', 'Go', 'Python'], i), stars: 4, born: 500, pushed: 6 + i * 40 })), events: many(26, (i) => [i * 2.1 % 28, i % 2 ? 'PullRequest' : 'Create', UPSTREAM]) },
  ditto: { age: 1500, followers: 20, following: 160, repos: many(5, (i) => ({ lang: cycle(['JavaScript', 'JavaScript', 'Python'], i), born: 700, pushed: 8 + i * 60 })), forks: 28, events: [[1, 'Fork', UPSTREAM], [3], [6, 'Watch', UPSTREAM], [9], [15, 'Fork', UPSTREAM], [21]] },
  porygon: { age: 2100, followers: 80, repos: many(12, (i) => ({ lang: cycle(['Python', 'TypeScript', 'Shell', 'Go', 'Rust', 'JavaScript'], i), topics: i % 4 ? ['automation', 'bot'] : ['github-actions', 'workflow'], stars: 15, forked: 3, born: 1100 - i * 70, pushed: 3 + i * 40 })), events: pushes(1, 4, 7, 7.1, 13, 19) },
  beldum: { age: 2700, followers: 110, repos: many(13, (i) => ({ lang: cycle(['Rust', 'C', 'Zig', 'C++', 'Rust'], i), stars: 22, forked: 3, born: 1500 - i * 80, pushed: 3 + i * 45 })), events: pushes(1, 2, 5, 9, 9.1, 16, 23) },
  ralts: { age: 1900, followers: 90, repos: many(12, (i) => ({ lang: cycle(['CSS', 'Vue', 'Svelte', 'HTML', 'TypeScript'], i), topics: ['design-system', 'ui'], stars: 16, forked: 2, born: 1000 - i * 70, pushed: 3 + i * 35 })), events: pushes(1, 3, 8, 12, 12.1, 21) },
  meowth: { age: 1600, followers: 85, repos: many(9, (i) => ({ lang: cycle(['TypeScript', 'JavaScript'], i), topics: ['saas', 'startup'], homepage: 'https://example.com', description: 'A small product', stars: 11, forked: 1, born: 800 - i * 70, pushed: 3 + i * 45 })), events: pushes(2, 5, 9, 17, 24) },
  smeargle: { age: 2200, followers: 130, repos: many(8, (i) => ({ name: cycle(['blog', 'notes', 'handbook-docs', 'writing', 'tutorials'], i), lang: cycle([null, 'MDX', 'HTML'], i), topics: ['documentation'], stars: 9, born: 1200 - i * 90, pushed: 4 + i * 60 })), events: pushes(3, 8, 14, 22) },
  caterpie: { age: 70, followers: 2, repos: many(2, (i) => ({ lang: cycle(['Python', 'HTML'], i), born: 60 - i * 20, pushed: 2 })), events: pushes(2, 7, 12, 18, 25) },
  magikarp: { age: 60, followers: 1, repos: [{ lang: 'JavaScript', born: 50, pushed: 3 }], events: pushes(3, 3.05, 3.1, 26) },
  snorlax: { age: 3900, followers: 140, repos: many(26, (i) => ({ lang: cycle(['Ruby', 'JavaScript', 'Go'], i), stars: 30, forked: 5, born: 3200 - i * 60, pushed: 420 + i * 40 })) },
  dratini: { age: 5400, followers: 21000, repos: many(45, (i) => ({ lang: cycle(['C', 'Rust', 'Go'], i), stars: 1800, forked: 260, born: 4600 - i * 80, pushed: 2 + i * 14 })), events: many(60, (i) => [i * 0.45, cycle(['Push', 'Push', 'IssueComment', 'Release'], i)]) },
  mewtwo: { age: 3800, followers: 32000, repos: many(30, (i) => ({ lang: cycle(['Python', 'Jupyter Notebook', 'Python', 'C++'], i), topics: ['deep-learning', 'llm'], stars: 2600, forked: 380, born: 2600 - i * 70, pushed: 2 + i * 14 })), events: many(60, (i) => [i * 0.45, cycle(['Push', 'Push', 'PullRequestReview'], i)]) },
};

export const DEMOS = Object.keys(PROFILES);
export const demoProfile = (family, now = Date.now()) => build(now, PROFILES[family]);
