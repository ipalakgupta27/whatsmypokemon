import { FAMILIES, TYPE_COLOURS, artworkUrl, spriteUrl } from './species.js';
import { assign, statMeanings, band, basisLine, heroFirst, statsCaption } from './rules.js';
import { LookupError, compareWithLast, lookup, parseUsername, quota } from './github.js';
import { DEMOS, demoProfile } from './demo.js';
import { cardImage } from './card-image.js';
import { journeyImage } from './share-image.js';
import { lead } from './lead.js';
import { SITE, appIntents, xIntent } from './share-links.js';
import { CalendarError, calendar, columns, peakYear, timeline, yearStats } from './years.js';

const $ = (id) => document.getElementById(id);
const thisYear = new Date().getFullYear();
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};
const section = (title, ...body) => el('section', {}, el('h3', { textContent: title }), ...body);
const button = $('search').querySelector('button');
const buttonText = button.textContent;

// Ditto takes on the colour of its top language.
const DITTO = { JavaScript: 'electric', TypeScript: 'water', Python: 'dragon', Rust: 'fire', Go: 'ice', HTML: 'fire', CSS: 'ghost', Ruby: 'psychic', PHP: 'ghost', Java: 'fire', C: 'steel', 'C++': 'psychic', Vue: 'grass', Shell: 'bug' };
const coloursFor = (r) => TYPE_COLOURS[r.family === 'ditto' ? DITTO[r.topLanguage] ?? 'poison' : r.stage.types[0]];

for (const [key, f] of Object.entries(FAMILIES)) {
  const id = f.stages[0][1];
  $('crowd').append(el('a', { href: `?demo=${key}`, ariaLabel: `${f.label} demo` }, el('img', { src: spriteUrl(id), alt: '' })));
  const line = f.stages.map((s) => s[2]).join(', ');
  $('families').append(el('li', { id: key },
    el('img', { src: spriteUrl(f.stages.at(-1)[1]), alt: '', loading: 'lazy' }),
    el('div', {}, el('h3', { textContent: line }), el('p', { textContent: `${f.earned}.` }))));
}

function since(t) {
  const m = Math.round((Date.now() - t) / 6e4);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}

const track = (name, data) => {
  try {
    window.va?.('event', data ? { name, data } : { name });
    window.gtag?.('event', name, data ?? {});
  } catch { /* analytics optional */ }
};
const isMobileShare = () => Boolean(navigator.share) && (matchMedia('(pointer: coarse)').matches || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

async function nativeShare({ poster, posterName, text, status, scope }) {
  track('share_native', { scope });
  status.textContent = 'Making your share card…';
  try {
    const file = new File([await poster()], posterName, { type: 'image/png' });
    const payload = navigator.canShare?.({ files: [file] }) ? { files: [file], text } : { text };
    try {
      await navigator.share(payload);
    } catch (e) {
      if (e?.name === 'AbortError' || !payload.files) throw e;
      await navigator.share({ text });
    }
    status.textContent = 'Shared.';
} catch (e) { status.textContent = e?.name === 'AbortError' ? '' : "Couldn't open share sheet. Try again."; }
}

let toastEl = null;
let toastTimer = 0;
function toast(msg) {
  if (!toastEl) {
    toastEl = el('p', { id: 'toast', role: 'status', ariaLive: 'polite' });
    document.body.append(toastEl);
  }
  clearTimeout(toastTimer);
  if (!msg) { toastEl.classList.remove('show'); return; }
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3500);
}

function copyPng(makeBlob) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return Promise.resolve(false);
  try {
    return navigator.clipboard.write([new ClipboardItem({ 'image/png': makeBlob() })]).then(() => true, () => false);
  } catch { return Promise.resolve(false); }
}

function saveBlob(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}

const TYPE_EMOJI = {
  electric: '⚡', normal: '⭐', fairy: '✨', psychic: '🔮', dark: '🌙',
  water: '💧', fire: '🔥', grass: '🌿', ice: '❄️', ghost: '👻',
  steel: '⚙️', bug: '🐛', dragon: '🐉', poison: '🧪', flying: '🪽',
};

function caption(r) {
  const name = r.stage.name;
  const lv = r.level;
  const type = r.stage.types[0];
  const emoji = TYPE_EMOJI[type] ?? '✨';
  const shiny = r.shiny ? ' (Shiny ✦)' : '';
  const past = r.year && r.year !== thisYear ? ` in ${r.year}` : '';
  const variants = [
    `My dev Pokémon${past} is ${name}${shiny} ${emoji} Level ${lv}. Pretty solid, right? Who's yours?`,
    `Apparently, I'm a ${name} dev${past}.${shiny} ${emoji} Lv. ${lv} and ready to ship. Who did you get?`,
    `My dev Pokémon${past} is ${name}${shiny} (Lv. ${lv}). ${emoji} Who's your coding companion?`,
    `${lv} levels of pure ${type} energy. My dev Pokémon${past} is ${name}${shiny}. ${emoji} What's yours, fellow devs?`,
    `${name}${shiny}. Lv. ${lv}. ${type[0].toUpperCase() + type.slice(1)} energy. ${emoji} That's my dev Pokémon${past}. What's yours?`,
    `Not all heroes wear capes. Some evolve into ${name}${shiny}${past}. ${emoji} Lv. ${lv}!`,
    `Took the dev Pokémon test and got a Lv. ${lv} ${name}${shiny}${past}! ${emoji} Drop yours below!`,
    `Time to reveal our developer Pokémon. Mine's ${name}${shiny}${past} ${emoji} Who are you getting?`,
    `Debugging with ${type} energy. ${emoji} My dev Pokémon${past} is ${name}${shiny} (Lv. ${lv}).`,
  ];
  return `${variants[Math.floor(Math.random() * variants.length)]} #whatsmypokemon`;
}

function badges(r) {
  return el('ul', { className: 'badges' },
    ...r.stage.types.map((t) => el('li', { className: 'type', textContent: t })),
    r.second && el('li', { textContent: `with ${r.second.label} energy` }),
    r.rarity !== 'Common' && el('li', { textContent: r.rarity }),
    r.shiny && el('li', { className: 'shiny', textContent: '✦ Shiny' }));
}

// A shiny's artwork gets a few twinkling stars around it.
function sparkling(art) {
  return el('span', { className: 'shine' }, art, ...Array.from({ length: 6 }, () => el('i', { ariaHidden: 'true', textContent: '✦' })));
}

// Share opens a few ways to post an image. A phone goes straight to its share sheet. Elsewhere there is one
// dropdown of apps. Their links can't carry a picture, so the image is put on the clipboard to paste in.
function shareControl({ poster, posterName, words, url, status, scope, save }) {
  const share = el('button', { className: 'solid', type: 'button', textContent: 'Share' });
  const message = () => `${words()} ${url}`;
  if (isMobileShare()) {
    share.onclick = () => nativeShare({ poster, posterName, text: message(), status, scope });
    return share;
  }
  const option = (label, className, job) => el('button', { className, type: 'button', textContent: label, onclick: job });
  const onX = option('X', '', async () => {
    track('share_x', { scope });
    const copyJob = copyPng(poster); // started before window.open while the page is focused
    window.open(xIntent(words(), url), '_blank', 'noopener'); // opened immediately so it isn't taken for a pop-up
    status.textContent = 'Copying your share card…';
    try {
      await poster();
      status.textContent = (await copyJob)
        ? 'X is open with your caption. Share card copied to clipboard — paste it into your post.'
        : `X is open with your caption. Use ${save} to attach the share card to your post.`;
    } catch { status.textContent = `X is open, but the share card couldn't be made. Use ${save} to try again.`; }
  });
  const others = appIntents(words(), url).map(([name, href]) => option(name, '', async () => {
    track('share_app', { scope, app: name });
    const copyJob = copyPng(poster); // started while the page is focused, so the card can be pasted in
    window.open(href, '_blank', 'noopener');
    status.textContent = (await copyJob) ? `${name} is open. Share card copied to clipboard, so you can paste it in.` : `${name} is open with your link.`;
  }));
  // Where the browser has its own share sheet, it stays one click away for everything else.
  const more = navigator.share ? option('More apps', '', () => nativeShare({ poster, posterName, text: message(), status, scope })) : null;
  const menu = el('div', { className: 'share-menu', hidden: true, role: 'group', ariaLabel: 'Share options' }, ...[onX, ...others, more].filter(Boolean));
  share.ariaHasPopup = 'true';
  share.ariaExpanded = 'false';
  share.onclick = () => {
    const opening = menu.hidden;
    menu.hidden = !opening;
    share.setAttribute('aria-expanded', String(opening));
    if (opening) {
      menu.classList.remove('up');
      const rect = share.getBoundingClientRect();
      const need = menu.offsetHeight + 16;
      if (innerHeight - rect.bottom < need && rect.top > need) menu.classList.add('up');
    }
  };
  menu.addEventListener('click', () => closeShareMenus());
  return el('span', { className: 'share' }, share, menu);
}

// A dropdown closes when an app is picked, on a click anywhere else, or with Escape.
function closeShareMenus(except) {
  for (const wrap of document.querySelectorAll('.share')) {
    if (wrap === except || wrap.lastChild.hidden) continue;
    wrap.lastChild.hidden = true;
    wrap.firstChild.setAttribute('aria-expanded', 'false');
  }
}
addEventListener('click', (e) => closeShareMenus(e.target.closest?.('.share')));
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = document.querySelector('.share-menu:not([hidden])');
  closeShareMenus();
  open?.parentNode.firstChild.focus();
});

function render(r, data) {
  const colours = coloursFor(r);
  for (const [k, v] of Object.entries(colours)) document.documentElement.style.setProperty(`--${k}`, v);

  const art = el('img', { alt: `${r.shiny ? 'Shiny ' : ''}${r.stage.name}`, src: artworkUrl(r.stage.id, r.shiny) });
  art.addEventListener('error', () => { art.className = 'pixel'; art.src = spriteUrl(r.stage.id); }, { once: true });
  const name = el('h2', { textContent: r.stage.name, tabIndex: -1 });

  const meanings = statMeanings(r.signals.yearOnly);
  const showBreakdown = !r.year || r.year === thisYear;
  const card = el('article', { className: 'card' },
    el('div', { className: 'who' },
      el('p', { className: 'trainer', textContent: lead(r) }),
      name,
      el('div', { className: 'reveal' }, el('p', { className: 'level', textContent: `Lv. ${r.level}` }), badges(r)),
      el('div', { className: 'art' }, r.shiny ? sparkling(art) : art),
      el('p', { className: 'next reveal', textContent: r.stage.branchWhy ? `Branched from Eevee through ${r.stage.branchWhy}.` : r.next }),
      !data.demo && r.signals.activeDays > 0 && el('p', { className: 'trainer-line reveal', textContent: `@${r.login} · ${r.signals.activeDays.toLocaleString('en-US')} active day${r.signals.activeDays === 1 ? '' : 's'}${r.year ? ` in ${r.year}` : ''}` })),
    showBreakdown && el('div', { className: 'facts reveal' },
      section(`Why ${r.stage.name}`, el('ul', { className: 'receipts' }, ...heroFirst(r.receipts).map((t) => el('li', { textContent: t })))),
      section('Stats', el('p', { className: 'small stats-note', textContent: statsCaption(r) }), el('dl', { className: 'stats' }, ...Object.entries(r.stats).map(([k, v], i) => {
        const fill = el('i', { className: band(v) }); fill.style.width = `${Math.max(v, 4)}%`;
        const ask = el('button', { className: 'ask', type: 'button' }, k, el('i', { ariaHidden: 'true', textContent: '?' }));
        ask.setAttribute('aria-describedby', `stat-${i}`);
        return el('div', {}, el('dt', {}, ask, el('span', { id: `stat-${i}`, className: 'tip', role: 'tooltip', textContent: meanings[k] })), el('dd', { className: 'bar', ariaHidden: 'true' }, fill), el('dd', { textContent: v }));
      }))),
      el('div', { className: 'pair' },
        section('Nature', el('strong', { textContent: r.nature }), el('p', { textContent: `Because this trainer ${r.nature === 'Timid' ? `has ${r.natureWhy}` : r.natureWhy}.` })),
        section('Ability', el('strong', { textContent: r.ability }), el('p', { textContent: `Earned by the ${FAMILIES[r.family].label} line.` }))),
      r.moves.length > 1 && section('Moves', el('ul', { className: 'moves' }, ...r.moves.map((m) => el('li', {}, el('b', { textContent: m.name }), m.detail)))),
      el('p', { className: 'small', textContent: basisLine(r) })));

  const download = el('button', { className: 'solid', type: 'button', textContent: 'Download PNG' });
  const status = { set textContent(msg) { toast(msg); } };

  download.onclick = async () => {
    track('download_card');
    download.disabled = true;
    status.textContent = '';
    try {
      saveBlob(await cardImage(r, colours), `${r.login}-${r.stage.name.toLowerCase()}${r.year ? `-${r.year}` : ''}.png`);
      status.textContent = 'Card downloaded.';
    } catch {
      status.textContent = "Couldn't load the artwork for the image. Try again.";
    }
    download.disabled = false;
  };
  const posterName = `${r.login}-${r.stage.name.toLowerCase()}${r.year ? `-${r.year}` : ''}-share.png`;
  let made = null;
  const poster = () => (made ??= cardImage(r, colours).catch((e) => { made = null; throw e; }));
  const share = data.demo ? null
    : shareControl({ poster, posterName, words: () => caption(r, session?.cards), url: SITE, status, scope: 'card', save: 'Download PNG' });
  // A copy saved on this device or shared cache costs no lookups. Refresh asks GitHub again.
  const saved = data.demo || !data.cached ? null : el('p', { className: 'saved small' },
    `Loaded from ${data.shared ? 'shared cache' : 'this device'} (saved ${since(data.at)}), so no lookups were used. `,
    el('button', { className: 'link', type: 'button', textContent: 'Refresh', onclick: () => { wantYear = r.year && r.year !== thisYear ? r.year : null; find(r.login, { push: false, force: true }); } }));
  const changed = data.demo || r.year ? null : compareWithLast(r);
  $('result').replaceChildren(
    ...(data.demo ? [demoBar(r.family)] : []),
    ...(changed ? [el('p', { className: 'change', textContent: changed })] : []),
    card, el('div', { className: 'actions' }, ...(saved ? [saved] : []), download, share),
    ...(showBreakdown ? [el('p', { className: 'footnote small', textContent: caveat(r, data) })] : []));
  $('result').hidden = false;
  document.body.classList.add('found');
  document.querySelector('h1 a').setAttribute('href', './');
  document.title = data.demo ? `${r.stage.name} demo · Whats my Pokemon` : r.year && r.year !== thisYear ? `In ${r.year}, @${r.login} coded like ${r.stage.name} · Whats my Pokemon` : `@${r.login} codes like ${r.stage.name} · Whats my Pokemon`;
  document.querySelectorAll('.mine').forEach((n) => n.classList.remove('mine'));
  $(r.family).classList.add('mine');

  // Who's that Pokémon? Silhouette first, then the reveal.
  const reveal = () => { card.classList.remove('hiding'); name.textContent = r.stage.name; };
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    card.classList.add('hiding');
    name.textContent = "Who's that?";
    const loaded = art.decode().catch(() => { });
    Promise.race([loaded, new Promise((ok) => setTimeout(ok, 4000))]).then(() => setTimeout(reveal, 900));
  }
  name.focus({ preventScroll: true });
  scrollTo({ top: 0 });
  showYears(data.demo ? null : session);
}

// --- one Pokémon per year ---
// What the page is showing: the lookup, and a card for every year if the calendar could be read.
let session = null;

function yearTile(card, peak) {
  const c = TYPE_COLOURS[card.stage.types[0]];
  const art = el('img', { alt: '', src: artworkUrl(card.stage.id, card.shiny), loading: 'lazy' });
  art.addEventListener('error', () => { art.className = 'pixel'; art.src = spriteUrl(card.stage.id); }, { once: true });
  const latest = card.year === thisYear;
  const pills = [
    card.year === peak && el('i', { className: 'peak', textContent: 'Peak year' }),
    card.rarity !== 'Common' && el('i', { className: 'gold', textContent: card.rarity }),
    card.shiny && el('i', { textContent: '✦ Shiny' }),
  ].filter(Boolean);
  const bar = el('span', { className: 'xp', ariaHidden: 'true' }, el('i', {}));
  bar.firstChild.style.width = `${card.level}%`;
  const [stat, total] = yearStats(card);
  const li = el('li', { className: latest ? 'tile current' : 'tile' },
    el('div', { className: 'tile-body' },
      el('span', { className: 'tile-art' }, art),
      pills.length ? el('span', { className: 'pills' }, ...pills) : null,
      el('span', { className: 'when', textContent: latest ? `${card.year} so far` : String(card.year) }),
      el('b', { textContent: card.stage.name }),
      el('span', { className: 'chips' }, ...card.stage.types.map((t) => el('i', { textContent: t }))),
      el('span', { className: 'level', textContent: `Lv. ${card.level}` }, bar),
      el('span', { className: 'stat', textContent: stat }),
      el('span', { className: 'was', textContent: total })));
  li.style.setProperty('--f', c.field); li.style.setProperty('--p', c.panel); li.style.setProperty('--i', c.ink);
  return li;
}

function showYears(s) {
  const host = $('years');
  if (!s) { host.hidden = true; host.replaceChildren(); return; }
  if (!s.cards) {
    host.hidden = false;
    host.replaceChildren(el('div', { className: 'collection' },
      el('h2', { textContent: 'Year by year' }),
      el('p', { className: 'note', textContent: "The yearly calendar couldn't be loaded right now, so only today's card is shown. Look this username up again in a bit to see every year." })));
    return;
  }
  const families = new Set(s.cards.map((c) => c.family));
  const slots = el('ul', { className: 'slots', ariaLabel: `${families.size} of ${Object.keys(FAMILIES).length} families` },
    ...Object.entries(FAMILIES).map(([key, f]) => el('li', { className: families.has(key) ? 'got' : '', ariaHidden: 'true', title: families.has(key) ? f.label : '' },
      el('img', { src: spriteUrl(f.stages[0][1]), alt: '', loading: 'lazy' }))));
  const first = s.cards[0].year;
  const createdYear = new Date(s.data.user.created_at).getUTCFullYear();
  const capped = first > createdYear;
  const n = s.cards.length;
  const colours = coloursFor(s.shown);
  const yearUrl = `${SITE}?u=${encodeURIComponent(s.login)}`;
  const yearCaption = `My ${n}-year coding evolution (${first}–${s.cards.at(-1).year}) — ${families.size} of ${Object.keys(FAMILIES).length} Pokémon unlocked. #whatsmypokemon\n\nSee yours:`;
  let made = null;
  const poster = () => (made ??= journeyImage(s, colours).catch((e) => { made = null; throw e; }));
  const status = { set textContent(msg) { toast(msg); } };
  const share = shareControl({ poster, posterName: `${s.login}-years.png`, words: () => yearCaption, url: yearUrl, status, scope: 'years', save: 'Download PNG' });
  const saveBtn = el('button', {
    className: 'solid', type: 'button', textContent: 'Download PNG', onclick: async () => {
      track('save_image', { scope: 'years' });
      saveBtn.disabled = true;
      status.textContent = 'Making your year-by-year card…';
      try { saveBlob(await poster(), `${s.login}-years.png`); status.textContent = 'Card downloaded.'; }
      catch { status.textContent = "Couldn't make the card. Try again."; }
      saveBtn.disabled = false;
    }
  });
  const tiles = el('ul', { className: 'tiles' }, ...s.cards.map((c) => yearTile(c, peakYear(s.cards))));
  tiles.style.setProperty('--wide', columns(n, 5));
  tiles.style.setProperty('--mid', columns(n, 4));
  host.hidden = false;
  host.replaceChildren(el('div', { className: 'collection' },
    el('div', { className: 'collection-head' },
      el('h2', { textContent: 'Year by year' }),
      el('div', { className: 'actions' }, saveBtn, share)),
    el('p', {
      className: 'note', textContent: n === 1
        ? `@${s.login} joined in ${first}. A new Pokémon is added each year, based only on that year.`
        : `${n} years, ${n} Pokémon, from ${first}${capped ? ` (showing the last 10 years; joined in ${createdYear})` : ''}. Each comes only from that year's public contribution calendar and the repos worked on that year, so a quiet year can sit below a busy one.`
    }),
    el('p', { className: 'note', textContent: `${families.size} of ${Object.keys(FAMILIES).length} families so far.` }),
    slots,
    tiles));
}

function idle() {
  session = null;
  latest++; // drop any lookup still in progress
  limited = false;
  button.disabled = false; button.textContent = buttonText;
  $('message').textContent = '';
  $('username').value = '';
}

function showYear(year) {
  const card = session?.cards?.find((c) => c.year === year) ?? session?.cards?.at(-1);
  if (!card) return;
  session.shown = card;
  render(card, session.data);
}

function demoBar(family) {
  const next = DEMOS[(DEMOS.indexOf(family) + 1) % DEMOS.length];
  return el('div', { className: 'demo-bar' },
    el('p', { textContent: 'This is a demo with a made-up profile. Enter your username above to find yours.' }),
    el('a', { className: 'quiet', href: `?demo=${next}`, textContent: 'Next demo' }));
}

function showDemo(family) {
  idle();
  const data = demoProfile(family);
  render({ ...assign(data), demo: true }, data);
}

// Demo and year links switch cards without reloading the page. Modified clicks still open a new tab.
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href^="?demo="], a[href^="?u="]');
  if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (link.dataset.year) { history.pushState(null, '', link.getAttribute('href')); shown = location.search; showYear(Number(link.dataset.year)); return; }
  history.pushState(null, '', link.getAttribute('href'));
  fromUrl();
});

function caveat(r, data) {
  if (r.year) {
    const parts = [`Based only on ${r.year === thisYear ? 'this year so far' : r.year}: the public contribution calendar, and repos created or last pushed that year. Private work only counts if the profile shows it.`];
    parts.push("Stars and forks count only for repos created that year, estimated from today's totals. Followers and earlier years don't count.");
    if (r.truncated) parts.push('Read from the 100 most recently pushed repos.');
    return parts.join(' ');
  }
  if (data.demo) return 'Real cards use public activity only, so private work never shows.';
  const parts = ['Based on public activity only. Private work is invisible here, so a low level means your Pokémon is hiding, not that you are.'];
  if (r.truncated) parts.push('Read from the 100 most recently pushed repos.');
  if (data.stale) parts.push(`GitHub couldn't be reached, so this uses data saved ${new Date(data.at).toLocaleString()}.`);
  return parts.join(' ');
}

// Countdown to GitHub's next hourly reset.
let allowance = null;
let limited = false; // is the message on screen about the limit?
function showQuota() {
  if (!allowance) return;
  const left = Math.ceil((allowance.resetAt - Date.now()) / 1000);
  if (left <= 0) {
    allowance = null;
    if (limited) { $('message').textContent = 'Lookups have reset. Try again now.'; limited = false; }
    setTimeout(refreshQuota, 1500);
    return;
  }
  const n = allowance.lookups;
  const lookups = n ? `${n} new lookup${n === 1 ? '' : 's'} left` : 'No new lookups left';
  // The hour only starts with the first lookup, so there is nothing to count down before that.
  $('quota').textContent = allowance.untouched ? lookups
    : `${lookups}. Resets in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  $('quota').classList.toggle('empty', n === 0);
  $('quota').hidden = false;
}
async function refreshQuota() {
  try { allowance = await quota(); showQuota(); } catch { allowance = null; $('quota').hidden = true; }
}
setInterval(showQuota, 1000);
refreshQuota();

let latest = 0;
let wantYear = null; // a year asked for in the address
async function find(text, { push = true, force = false } = {}) {
  const login = parseUsername(text);
  if (!login) {
    $('message').textContent = text.trim() ? "That isn't a valid GitHub username. Use letters, numbers and single hyphens." : 'Enter a GitHub username first.';
    $('username').focus();
    return;
  }
  if (!force && session && session.login.toLowerCase() === login.toLowerCase()) {
    $('message').textContent = '';
    if (wantYear && session.shown?.year !== wantYear) showYear(wantYear);
    return;
  }
  const turn = ++latest;
  $('message').textContent = '';
  limited = false;
  button.disabled = true;
  button.textContent = 'Looking…';
  let fromCache = false;
  try {
    const data = await lookup(login, { force });
    fromCache = Boolean(data.cached);
    if (turn !== latest) return;
    // One card per year needs the contribution calendar. If it can't be read, today's card still works.
    let cards = null;
    try { cards = timeline(data, await calendar(login, { force })); } catch (e) { if (!(e instanceof CalendarError)) console.error(e); }
    if (turn !== latest) return;
    const shownCard = (wantYear && cards?.find((c) => c.year === wantYear)) || cards?.at(-1) || assign(data);
    $('username').value = shownCard.login;
    if (push) { history.pushState(null, '', `?u=${encodeURIComponent(shownCard.login)}`); shown = location.search; }
    session = { login: shownCard.login, data, cards, shown: shownCard };
    track('lookup', { source: data.shared ? 'shared' : data.cached ? 'local' : 'live', pokemon: shownCard.stage.name });
    render(shownCard, data);
  } catch (e) {
    if (turn !== latest) return;
    if (!(e instanceof LookupError)) console.error(e);
    limited = e.kind === 'limit';
    $('message').textContent = e instanceof LookupError ? e.message : 'Something went wrong while reading that profile. Try again.';
  } finally {
    if (!fromCache) refreshQuota();
    if (turn === latest) { button.disabled = false; button.textContent = buttonText; }
  }
}

$('search').addEventListener('submit', (e) => { e.preventDefault(); wantYear = null; find($('username').value); });

history.scrollRestoration = 'manual'; // results always open at the top
let shown = location.search;
function fromUrl() {
  shown = location.search;
  const params = new URLSearchParams(location.search);
  const demo = params.get('demo');
  const year = Number(params.get('year')) || null;
  if (DEMOS.includes(demo)) { showDemo(demo); return; }
  const u = params.get('u');
  if (u) {
    // Moving between years of the person already on screen needs no new lookup.
    if (session?.cards && session.login.toLowerCase() === u.toLowerCase()) { showYear(year ?? session.cards.at(-1).year); return; }
    wantYear = year;
    $('username').value = u; find(u, { push: false }); return;
  }
  landing();
}
function landing() {
  latest++;
  button.disabled = false; button.textContent = buttonText;
  document.body.classList.remove('found');
  document.querySelector('h1 a').removeAttribute('href');
  document.documentElement.removeAttribute('style');
  document.title = 'Whats my Pokemon';
  document.querySelectorAll('.mine').forEach((n) => n.classList.remove('mine'));
  $('result').hidden = true;
  $('username').value = '';
  showYears(null);
  scrollTo({ top: 0 });
}
// Hash links to a family also fire popstate; only react when the username changes.
addEventListener('popstate', () => { if (location.search !== shown || !location.hash) fromUrl(); });
if (location.search) fromUrl();
