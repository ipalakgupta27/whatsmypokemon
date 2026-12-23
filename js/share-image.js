// A poster for social feeds: 1080 x 1350, the big artwork, and one Pokémon per year along the bottom.
import { FAMILIES, TYPE_COLOURS, artworkUrl } from './species.js';
import { loadImage } from './card-image.js';
import { lead } from './lead.js';
import { change } from './years.js';

const W = 1080, H = 1350, M = 64;
const DISPLAY = '"Dela Gothic One", "Arial Black", sans-serif';
const BODY = '"M PLUS Rounded 1c", system-ui, sans-serif';

// Up to n cards, always including the first and the latest year, spread evenly between.
export function sample(cards, n = 8) {
  if (cards.length <= n) return cards;
  return [...new Set(Array.from({ length: n }, (_, i) => cards[Math.round((i * (cards.length - 1)) / (n - 1))]))];
}

export async function shareImage(r, { field, panel, ink }, cards = null) {
  const strip = cards && cards.length > 1 ? sample(cards) : null;
  const [art, ...thumbs] = await Promise.all([
    loadImage(artworkUrl(r.stage.id, r.shiny)),
    ...(strip ?? []).map((k) => loadImage(artworkUrl(k.stage.id, k.shiny)).catch(() => null)),
    ...[`400 90px ${DISPLAY}`, `700 30px ${BODY}`, `800 30px ${BODY}`].map((f) => document.fonts.load(f, 'Pokémon').catch(() => { })),
  ]);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const c = canvas.getContext('2d');
  const box = (x, y, w, h, radius, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, radius); c.fill(); };
  const text = (str, x, y, size, { font = BODY, weight = 700, max = W - 2 * M, fill = ink, align = 'left' } = {}) => {
    do { c.font = `${weight} ${size}px ${font}`; } while (c.measureText(str).width > max && --size > 14);
    c.fillStyle = fill; c.textAlign = align;
    c.fillText(str, x, y);
    return c.measureText(str).width;
  };

  // background: the type colour, a glow behind the artwork, and a huge pokéball outline
  c.fillStyle = field; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, 640, 40, W / 2, 640, 520);
  glow.addColorStop(0, 'rgba(255,255,255,.7)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  c.save(); c.globalAlpha = 0.09; c.strokeStyle = ink; c.lineWidth = 44;
  c.beginPath(); c.arc(W - 40, 1000, 470, 0, Math.PI * 2); c.stroke();
  c.beginPath(); c.moveTo(W - 510, 1000); c.lineTo(W + 430, 1000); c.stroke();
  c.restore();

  // header
  c.font = `800 24px ${BODY}`;
  const label = 'WHATS MY POKEMON';
  box(M, 52, c.measureText(label).width + 44, 52, 26, ink);
  text(label, M + 22, 87, 24, { weight: 800, fill: '#fff' });
  const past = r.year && r.year !== new Date().getFullYear();
  if (r.year) text(past ? String(r.year) : `${r.year} so far`, W - M, 90, 36, { font: DISPLAY, weight: 400, align: 'right', max: 360 });

  text(lead(r), M, 188, 42, { max: W - 2 * M });
  text(r.stage.name, M, 316, 150, { font: DISPLAY, weight: 400, max: W - 2 * M });
  c.drawImage(art, (W - 640) / 2, 340, 640, 640);

  // level, ability and badges
  text(`Lv. ${r.level}`, M, 1052, 64, { font: DISPLAY, weight: 400, max: 360 });
  text(r.ability, W - M, 1052, 34, { align: 'right', max: 520 });
  const badges = [...r.stage.types.map((t) => [t[0].toUpperCase() + t.slice(1), true]),
  r.rarity !== 'Common' && [r.rarity], r.shiny && ['✦ Shiny']].filter(Boolean);
  let x = M;
  for (const [name, solid] of badges) {
    c.font = `800 28px ${BODY}`;
    const w = c.measureText(name).width + 44;
    box(x, 1080, w, 50, 25, solid ? ink : '#fff');
    text(name, x + 22, 1115, 28, { weight: 800, fill: solid ? '#fff' : ink });
    x += w + 12;
  }

  // one Pokémon a year, or the first receipts when the years can't be read
  box(32, 1150, W - 64, 150, 40, panel);
  if (strip) {
    text('One Pokémon every year', M, 1190, 26, { weight: 800, max: 420 });
    const gap = 10, size = 68, n = strip.length, cy = 1232;
    const slot = (W - 2 * M - gap * (n - 1)) / n;
    c.save(); c.globalAlpha = 0.22; c.fillStyle = ink; c.fillRect(M, cy - 1, W - 2 * M, 3); c.restore();
    strip.forEach((k, i) => {
      const cx = M + i * (slot + gap) + slot / 2;
      const here = k.year === r.year;
      c.beginPath(); c.arc(cx, cy, 34, 0, Math.PI * 2);
      c.fillStyle = here ? '#fff' : panel; c.fill();
      c.lineWidth = here ? 5 : 3; c.strokeStyle = ink; c.stroke();
      if (thumbs[i]) c.drawImage(thumbs[i], cx - size / 2, cy - size / 2, size, size);
      text(String(k.year), cx, 1290, 22, { weight: here ? 800 : 700, align: 'center', max: slot });
    });
  } else {
    r.receipts.slice(0, 2).forEach((line, i) => text(line, M, 1204 + i * 52, 30, { max: W - 2 * M - 16 }));
  }
  text('Unofficial fan project · Based on public GitHub activity · whatsmypokemon.palak.wiki', W / 2, 1330, 22, { weight: 700, align: 'center', max: W - 2 * M });

  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('No image'))), 'image/png'));
}

// Whole year-by-year journey grid for sharing.
export async function journeyImage(s, { field, ink }) {
  const cards = s.cards;
  const n = cards.length;
  const cols = n <= 2 ? n : n <= 6 ? 3 : n <= 16 ? 4 : 5;
  const rows = Math.ceil(n / cols);
  const gap = 16;
  const tileW = (W - 2 * M - gap * (cols - 1)) / cols;
  const tileH = cols <= 3 ? 280 : cols === 4 ? 236 : 204;
  const topY = 204;
  const height = Math.max(760, topY + rows * tileH + (rows - 1) * gap + 84);

  const [arts] = await Promise.all([
    Promise.all(cards.map((k) => loadImage(artworkUrl(k.stage.id, k.shiny)).catch(() => null))),
    ...[`400 72px ${DISPLAY}`, `700 28px ${BODY}`, `800 28px ${BODY}`].map((f) => document.fonts.load(f, 'Pokémon').catch(() => { })),
  ]);

  const canvas = Object.assign(document.createElement('canvas'), { width: W, height });
  const c = canvas.getContext('2d');
  const box = (x, y, w, h, radius, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, radius); c.fill(); };
  const text = (str, x, y, size, { font = BODY, weight = 700, max = W - 2 * M, fill = ink, align = 'left' } = {}) => {
    do { c.font = `${weight} ${size}px ${font}`; } while (c.measureText(str).width > max && --size > 11);
    c.fillStyle = fill; c.textAlign = align;
    c.fillText(str, x, y);
  };

  c.fillStyle = field;
  c.fillRect(0, 0, W, height);

  c.font = `800 22px ${BODY}`;
  const badge = 'YEAR BY YEAR';
  box(M, 48, c.measureText(badge).width + 40, 44, 22, ink);
  text(badge, M + 20, 77, 22, { weight: 800, fill: '#fff' });
  text('whatsmypokemon.palak.wiki', W - M, 77, 22, { weight: 800, align: 'right', max: 360 });

  const families = new Set(cards.map((k) => k.family));
  text(`@${s.login}’s journey`, M, 146, 54, { font: DISPLAY, weight: 400, max: W - 2 * M });
  text(`${n} ${n === 1 ? 'year' : 'years'} (${cards[0].year}–${cards.at(-1).year}) · ${families.size} of ${Object.keys(FAMILIES).length} families`, M, 182, 26, { max: W - 2 * M });

  cards.forEach((card, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = M + col * (tileW + gap);
    const y = topY + row * (tileH + gap);
    const tc = TYPE_COLOURS[card.stage.types[0]];
    const artH = Math.round(tileH * 0.54);

    box(x, y, tileW, tileH, 20, tc.panel);
    c.save();
    c.beginPath();
    c.roundRect(x, y, tileW, artH, [20, 20, 0, 0]);
    c.clip();
    c.fillStyle = tc.panel;
    c.fillRect(x, y, tileW, artH);
    c.globalAlpha = 0.55;
    c.fillStyle = tc.field;
    c.fillRect(x, y, tileW, artH);
    c.restore();

    const art = arts[i];
    if (art) {
      const sArt = Math.min(tileW - 24, artH - 16);
      c.drawImage(art, x + (tileW - sArt) / 2, y + (artH - sArt) / 2, sArt, sArt);
    }

    const pad = 14;
    const maxW = tileW - pad * 2;
    const yearSize = cols <= 3 ? 20 : 17;
    const nameSize = cols <= 3 ? 26 : 21;
    const metaSize = cols <= 3 ? 17 : 15;
    const textTop = y + artH + (cols <= 3 ? 28 : 24);
    text(String(card.year), x + pad, textTop, yearSize, { font: DISPLAY, weight: 400, fill: tc.ink, max: maxW });
    text(card.stage.name, x + pad, textTop + (cols <= 3 ? 28 : 23), nameSize, { font: DISPLAY, weight: 400, fill: tc.ink, max: maxW });
    text(`Lv. ${card.level}`, x + pad, textTop + (cols <= 3 ? 52 : 44), metaSize, { weight: 700, fill: tc.ink, max: maxW });
    c.save();
    c.globalAlpha = 0.8;
    text(change(cards[i - 1] ?? null, card), x + pad, textTop + (cols <= 3 ? 74 : 63), metaSize, { weight: 500, fill: tc.ink, max: maxW });
    c.restore();
  });

  const footY = height - 30;
  text('Unofficial fan project. Based on public GitHub activity.', M, footY, 20, { max: W - 2 * M });

  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('No image'))), 'image/png'));
}
