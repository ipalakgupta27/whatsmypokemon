// Draws the shareable card as a 1080 x 1350 PNG.
import { artworkUrl } from './species.js';
import { lead } from './lead.js';
import { band, basisLine, heroFirst, statsCaption } from './rules.js';

const W = 1080, H = 1350, M = 64;
const DISPLAY = '"Dela Gothic One", "Arial Black", sans-serif';
const BODY = '"M PLUS Rounded 1c", system-ui, sans-serif';

export const loadImage = (src) => new Promise((ok, fail) => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => ok(img);
  img.onerror = fail;
  img.src = src;
});

export async function cardImage(r, { field, panel, ink }) {
  const [art] = await Promise.all([
    loadImage(artworkUrl(r.stage.id, r.shiny)),
    ...[`400 90px ${DISPLAY}`, `700 30px ${BODY}`, `800 30px ${BODY}`].map((f) => document.fonts.load(f, 'Pokémon').catch(() => {})),
  ]);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const c = canvas.getContext('2d');
  const box = (x, y, w, h, radius, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, radius); c.fill(); };
  // Shrinks text until it fits, so long usernames never overflow.
  const text = (str, x, y, size, { font = BODY, weight = 700, max = W - 2 * M, fill = ink, align = 'left' } = {}) => {
    do { c.font = `${weight} ${size}px ${font}`; } while (c.measureText(str).width > max && --size > 14);
    c.fillStyle = fill; c.textAlign = align;
    c.fillText(str, x, y);
    return c.measureText(str).width;
  };

  c.fillStyle = field; c.fillRect(0, 0, W, H);
  c.drawImage(art, W - 570, 150, 540, 540);
  if (r.shiny) [[500, 330, 54], [1000, 190, 36], [530, 470, 34], [1030, 430, 56], [640, 680, 40], [960, 660, 30]].forEach(([x, y, size]) => {
    c.save(); c.shadowColor = '#fff'; c.shadowBlur = 18; text('✦', x, y, size, { fill: '#fff', max: 80, align: 'center' }); c.restore();
  });

  text(lead(r), M, 104, 38, { max: 900 });
  text(r.stage.name, M, 212, 104, { font: DISPLAY, weight: 400, max: 820 });
  text(`Lv. ${r.level}`, M, 296, 56, { font: DISPLAY, weight: 400 });

  let y = 336;
  const badges = [...r.stage.types.map((t) => [t[0].toUpperCase() + t.slice(1), true]),
    r.second && [`with ${r.second.label} energy`], r.rarity !== 'Common' && [r.rarity], r.shiny && ['✦ Shiny']].filter(Boolean);
  for (const [label, solid] of badges) {
    c.font = `700 28px ${BODY}`;
    box(M, y, c.measureText(label).width + 40, 48, 24, solid ? ink : panel);
    text(label, M + 20, y + 34, 28, { fill: solid ? '#fff' : ink });
    y += 58;
  }
  text(`${r.nature} nature`, M, 640, 32, { max: 400 });
  text(r.ability, M, 682, 32, { max: 400 });

  box(32, 716, W - 64, H - 748, 44, panel);
  // the headline receipt is taller and bigger than the other two
  heroFirst(r.receipts).forEach((line, i) => {
    const top = i ? 826 + (i - 1) * 56 : 738;
    box(M, top, W - 2 * M, i ? 48 : 80, 18, '#fff');
    text(line, M + 24, top + (i ? 33 : 53), i ? 27 : 40, { weight: i ? 700 : 800, max: W - 2 * M - 48 });
  });
  text(statsCaption(r), M, 962, 22, { max: W - 2 * M });

  Object.entries(r.stats).forEach(([k, v], i) => {
    const x = i < 3 ? M : W / 2 + 16, top = 1002 + (i % 3) * 54, bar = 230;
    text(k, x, top, 28, { max: 120 });
    c.save(); c.globalAlpha = 0.16; box(x + 130, top - 20, bar, 20, 10, ink); c.restore();
    box(x + 130, top - 20, Math.max(20, (bar * v) / 100), 20, 10, { high: '#1f8a4c', mid: '#d98a00', low: '#7d7d7d' }[band(v)]);
    text(String(v), x + 436, top, 28, { weight: 800, align: 'right' });
  });

  const gap = 14, w = (W - 2 * M - gap * (Math.max(r.moves.length, 1) - 1)) / Math.max(r.moves.length, 1);
  (r.moves.length > 1 ? r.moves : []).forEach((m, i) => {
    const x = M + i * (w + gap);
    c.save(); c.globalAlpha = 0.5; box(x, 1160, w, 88, 18, field); c.restore();
    text(m.name, x + 20, 1200, 28, { weight: 800, max: w - 40 });
    text(m.detail, x + 20, 1232, 23, { max: w - 40 });
  });
  text(`${basisLine(r)} Unofficial fan project.`, M, 1292, 23, { max: 590 });
  text('whatsmypokemon.palak.wiki', W - M, 1292, 23, { weight: 800, align: 'right', max: 340 });

  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('No image'))), 'image/png'));
}
