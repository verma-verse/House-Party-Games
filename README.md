# House-Party-Games

A collection of house party games. A fast, mobile-first, local-first web app for groups playing together in person, with configurable house rules instead of jumping across unrelated websites.

## Stack

- React + TypeScript
- Vite (single-page static build)
- Tailwind CSS
- Browser LocalStorage for the player roster and saved house rules
- No backend, accounts, database or paid API

## Getting started

Requires Node.js 22.18+ (or newer LTS) and npm.

```sh
npm ci
npm run dev
```

Vite serves the application at the local URL printed in the terminal.

```sh
npm test     # storage tests
npm run build # typecheck and production bundle → dist/
npm run preview
```

## Structure

```
src/
  components/   # Reusable cards, roster and rules editor
  games/        # Definition and default rules per game
  lib/          # Versioned storage and shared hooks
  App.tsx       # Single-page lobby
  index.css     # Tailwind theme
tests/
```

To add a game definition, put its typed module in `src/games/` and register it in `registry.ts`. Gameplay logic will live alongside each game, with reusable session utilities in `src/lib/`.

## Hosting

The production build is entirely static. Build command: `npm run build`; output directory: `dist`.

| Host | Setup |
| --- | --- |
| Cloudflare Pages | Git integration, Vite preset, build output `dist`. |
| Vercel | Import the repo, choose Vite, build output `dist`. Hobby is personal/non-commercial only. |
| GitHub Pages | Use GitHub Actions to build and publish `dist`. GitHub Free requires a public repo; private repo Pages requires an eligible paid plan. |

The repository is currently private. Keep it private unless the owner chooses to open-source it. Cloudflare Pages or Vercel can serve a public website from a private repo, subject to their free-tier eligibility. No provider connection or deployment is configured yet.

## Roadmap

- [x] Responsive single-page lobby
- [x] Shared local roster and editable house rules
- [x] Initial original game definitions for social deduction and fishbowl-style guessing
- [ ] Implement a word-based deduction game with hidden roles, pass-and-play handoffs, voting and adjustable win conditions
- [ ] Implement team guessing with original prompt packs, scoring and customizable timed rounds
- [ ] Shared team formation, randomization, timers and scoring
- [ ] Game state recovery and offline support
- [ ] Additional group games and rule variations

The current starter is a lobby and rule editor, not a completed game engine. Browser storage is origin- and device-specific; there is no cross-device synchronization, and secrets on a shared device are not cryptographically private from other users of that device.
