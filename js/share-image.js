// A poster for social feeds: 1080 x 1350, the big artwork, and one Pokémon per year along the bottom.
import { artworkUrl } from './species.js';
import { loadImage } from './card-image.js';
import { lead } from './lead.js';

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
    ...[`400 90px ${DISPLAY}`, `700 30px ${BODY}`, `800 30px ${BODY}`].map((f) => document.fonts.load(f, 'Pokémon').catch(() => {})),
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
  const label = 'DEV POKÉMON';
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
  text('Unofficial fan project. Based on public GitHub activity.', W / 2, 1330, 22, { weight: 700, align: 'center', max: W - 2 * M });

  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('No image'))), 'image/png'));
}
