// X's post link can carry text and a link, but not an image, so the poster is saved alongside it.
const MAX = 280 - 24; // a post is 280 characters, and X counts the link as 23 plus a space

export function xIntent(text, url) {
  const t = text.length > MAX ? `${text.slice(0, MAX - 1).trimEnd()}…` : text;
  return `https://x.com/intent/post?text=${encodeURIComponent(t)}&url=${encodeURIComponent(url)}`;
}
