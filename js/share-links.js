// X's post link can carry text and a link, but not an image, so the poster is saved alongside it.
// Shares always point at the front page, so whoever sees one can look up their own.
export const SITE = 'https://whatsmypokemon.palak.wiki/';

const MAX = 280 - 24; // a post is 280 characters, and X counts the link as 23 plus a space

export function xIntent(text, url) {
  const t = text.length > MAX ? `${text.slice(0, MAX - 1).trimEnd()}…` : text;
  return `https://x.com/intent/post?text=${encodeURIComponent(t)}&url=${encodeURIComponent(url)}`;
}

// Where to send people when the browser has no share sheet of its own. These links carry words and the
// address, never a picture.
export function appIntents(text, url) {
  const e = encodeURIComponent, both = e(`${text} ${url}`);
  return [
    ['LinkedIn', `https://www.linkedin.com/feed/?shareActive=true&text=${both}`],
    ['WhatsApp', `https://wa.me/?text=${both}`],
    ['Telegram', `https://t.me/share/url?url=${e(url)}&text=${e(text)}`],
    ['Reddit', `https://www.reddit.com/submit?url=${e(url)}&title=${e(text.split('\n')[0])}`],
  ];
}
