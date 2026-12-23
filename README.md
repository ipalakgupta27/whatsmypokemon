# Dev Pokémon

Enter a GitHub username and see which Pokémon its public activity earns. It's a static site with no backend, build step or login.

```bash
npm run dev
```

Then open http://localhost:4173. Run the rule tests with `npm test`. To deploy, upload the folder to any static host.

## Files

- `js/rules.js`: the assignment rules, as pure functions (signals, level, family, stage, receipts)
- `js/species.js`: families, stages, thresholds and colours
- `js/github.js`: the three GitHub calls, a six-hour browser cache, and error messages
- `js/demo.js`: a made-up profile for each family, shown at `?demo=pikachu` and so on without any GitHub calls
- `js/years.js`: the contribution calendar, and one card per year built from it
- `js/share-image.js`: the social-feed poster
- `js/card-image.js`: the PNG card
- `js/app.js`: the page

## One Pokémon per year

Nothing is added by hand. The page builds a card for every year since the account was created, and **each card comes from that year alone**. Nothing carries over, so a quiet year can sit below a busy one.

- **What a year is read from:** that year's public contribution calendar, and the repos *worked on* that year (created that year, or last pushed that year). The same rules produce the card, with gentler thresholds for a whole year: active on half the days counts as "most days", and a long silence is 45 days, not 16.
- **Level** comes from the year's shipping (repos and push volume), consistency (share of days active) and, where the year has any, stars and people-work. There is no account-age bonus.
- **Snorlax** now also means a year of almost no activity (under about 3% of days) for an account older than a year. **Magikarp** is a year with too little to read a trait from. The first year of an account is read as a new trainer.
- **Stars and forks** count only for repos created that year, as a share of today's totals. Older repos' stars were earned over years we can't see, so they don't count. **Followers** aren't counted in any year, so Legendary needs a year with 10,000+ stars on repos made that year.
- **This year** is read up to today, plus the last 30 days of reviews, comments and pull requests so the helper families stay reachable.
- Click a year to see its full card. `?u=name&year=2019` links straight to one.
- If the calendar can't be loaded, the page falls back to today's card alone (which does use the account's whole history) and says so.

The calendar comes from a third-party service, [github-contributions-api.jogruber.de](https://github.com/grubersjoe/github-contributions-api), which receives the username being looked up. It reads public profiles, so private work only counts if the profile shows it. It doesn't use any of GitHub's 60 calls an hour.

**Share** builds a 1080 x 1350 poster: the big artwork, level, type badges, and a strip with the Pokémon from up to 8 of the years. On phones it opens the share sheet with the image and a caption. Elsewhere it saves the image and copies the caption and link. The link is whatever address the page is on, so it only works for others once the site is hosted.

## Where this differs from the v1 rules document

GitHub's public API (checked 23 Dec 2026) no longer supplies two things the document relied on.

- **Commit counts:** push events don't include them. Each push counts as one; the cap of 10 applies only if GitHub supplies counts again.
- **A 90-day window:** public events only go back 30 days. Consistency uses active days in that window, with repo dates filling in up to 90 days. If 100 events cover less than 30 days, receipts only claim the days covered.

Choices made where the document left room:

- Legendary needs 10,000+ stars or 5,000+ followers. Mewtwo also needs an AI signal across several repos, not just one hit. The Dratini line needs an account at least 8 years old.
- Consistency and shipping ramp up over an account's first year, so new accounts start low.
- For accounts with more than 100 repos, only the 100 most recently pushed are read.
- Evolution and form-change notes compare with the last result seen in the same browser.

GitHub allows 60 unauthenticated calls an hour per IP address, which is about 20 uncached lookups per visitor.

Unofficial fan project. Pokémon names and artwork belong to their owners; artwork loads from [PokéAPI sprites](https://github.com/PokeAPI/sprites).
