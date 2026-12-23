// The line above a Pokémon's name, shared by the page, the PNG and the share poster.
export function lead(r, thisYear = new Date().getFullYear()) {
  if (r.demo) return 'A made-up dev codes like';
  if (r.year && r.year !== thisYear) return `In ${r.year}, @${r.login} coded like`;
  return `@${r.login} codes like`;
}
