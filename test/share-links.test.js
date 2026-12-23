import test from 'node:test';
import assert from 'node:assert/strict';
import { xIntent } from '../js/share-links.js';

test('the X post link carries the caption and the page address, encoded', () => {
  const u = new URL(xIntent('As a developer, I code like Charizard (Lv. 77). #DevPokemon', 'https://example.com/?u=octocat&year=2015'));
  assert.equal(u.origin + u.pathname, 'https://x.com/intent/post');
  assert.equal(u.searchParams.get('text'), 'As a developer, I code like Charizard (Lv. 77). #DevPokemon');
  assert.equal(u.searchParams.get('url'), 'https://example.com/?u=octocat&year=2015');
});

test('a long caption is trimmed so the post, with its link, still fits in 280 characters', () => {
  const u = new URL(xIntent('word '.repeat(100), 'https://example.com/'));
  const text = u.searchParams.get('text');
  assert.ok(text.length + 24 <= 280, String(text.length));
  assert.ok(text.endsWith('…'));
});
