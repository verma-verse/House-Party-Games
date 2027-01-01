# House-Party-Games

A mobile-first party game collection for groups playing together in person. All gameplay runs locally in the browser. React + TypeScript, Vite and Tailwind CSS; no backend, accounts, room server or paid API.

## Getting started

Requires Node.js 22.18+ (or newer LTS) and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

## Games

### Mr. White — pass-and-play

1. Configure 3–30 players, a difficulty, word category and the number of Undercover and Mr. White players (at least one opposing player; combined opponents must be fewer than Civilians).
2. Pass one phone around. Each player gets a single private reveal: Civilians see the common word, Undercover see the related word, and Mr. White receives no word and knows their role. Neither other role is labeled.
3. The app randomizes a speaking order every round, with a non-White speaker first. Each active player says one word.
4. The group discusses and votes physically. Confirm any number of eliminations or choose to start the next speaking round. Ordinary eliminated roles are secret until game over.
5. An eliminated Mr. White reveals their role and gets one spoken guess at the Civilian word. If the group judges it correct, Mr. White wins immediately; otherwise continue normally.
6. Civilians win once all opponents are eliminated. If surviving opponents reach parity with Civilians, the surviving opposing faction wins (both factions if both survive). A White's elimination guess is resolved first.
7. Results reveal everyone's role and assigned word. Play Again retains players and setup, but randomizes roles and chooses another eligible word pair where possible. End game is available throughout gameplay; after confirmation, the game ends early without a winner and reveals all roles and words.

The original word-pair bank is in `src/games/mr-white/words.ts`: English, Easy/Medium/Hard, with selectable categories and session-scoped non-repetition until the eligible pool is exhausted. A curated bank works offline and makes related words predictable; external word APIs are unnecessary.

## Local storage

- Long-lived known player names and last setup are saved to LocalStorage. Prior names appear in the input suggestions.
- The complete current game survives refreshes. Word reveal consumption is persisted **before** the word is displayed; refreshing an already revealed card does not reveal it again.
- Played word-pair IDs are kept in SessionStorage, with the currently persisted pair also excluded from a replay when possible.
- Browser storage is origin- and device-specific, not cryptographically private from anyone inspecting browser developer tools. No data is sent to a server.

## Structure

```
src/
  components/        # Reusable name autocomplete
  games/mr-white/    # Pure game engine, typed data, word bank and UI
  lib/storage.ts     # Validated browser storage
  App.tsx            # Homepage and single-page game flow
  index.css          # Tailwind theme
tests/
```

## Deployment

The production build is entirely static. Build command: `npm run build`, output directory: `dist`. Use the existing Cloudflare Pages Git integration; pushing changes to main triggers production deployment. A preview build can be deployed from any branch. Node.js 24 works with the current dependencies.

GitHub Pages (public repo on GitHub Free) and Vercel Hobby (personal/non-commercial) are also options.

## Roadmap

- [x] Mr. White single-device game
- [x] Custom player counts, role counts, difficulty and word categories
- [x] One-time secret reveals, randomized speaking rounds, votes and guesses
- [x] Results, replay and refresh recovery
- [ ] More group games
- [ ] Optional offline/PWA caching and accessibility improvements
