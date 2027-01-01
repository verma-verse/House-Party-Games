# House-Party-Games

A mobile-first party game collection for groups playing together in person. React + TypeScript, React Router, Vite and Tailwind CSS. Mr. White runs locally without a backend; Fishbowl synchronizes multiplayer sessions via Cloudflare Workers and SQLite-backed Durable Objects. No player accounts or paid APIs are required.

## Getting started

Requires Node.js 22.18+ (or newer LTS) and npm.

```sh
npm ci
npm run dev           # frontend
# In a second terminal, for Fishbowl:
npm run dev:worker    # local room server
npm test
npm run typecheck:worker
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

### Fishbowl — multiplayer

1. Create a room or join using a six-character code or invite link. The host participates. Lobby capacity is 30; at least 4 players are necessary to start. The host can remove players, configure 3–10 cards per player (default 3), select 30/60/90/120-second turns and choose the modes.
2. The host starts submissions, closing the lobby to newcomers. Existing players can reconnect from the same device. Each participant submits exactly the selected number of private, noneditable words or phrases; duplicates and inside jokes are welcome.
3. When everyone submits, random balanced Blue/Green teams appear. The host can shuffle, swap players between teams or move a player from a larger team to a smaller team.
4. The host starts play. Blue goes first, followed by Green. Each pair of turns uses the same mode (Description, Password or Charades), cycling selected modes across one shared deck. Each team has a randomized rotating actor queue.
5. The current actor alone can start the authoritative timer, view the card, pass it back to the bowl or mark a correct guess for one point. Teammates guess aloud. At timeout the unguessed card returns to the bowl and the next actor is assigned automatically. An assigned actor who goes offline before starting has a 10-second grace period, then the game chooses a connected teammate or, if none, a connected opposing actor. If everyone is offline, the next ready turn waits.
6. The game ends when the bowl is empty or the host confirms End game. The higher scoring team wins; equal scores are a draw. All players see the same scoreboard and results.

## Local storage

- Long-lived known player names and last setup are saved to LocalStorage. Prior names appear in the input suggestions.
- The complete current game survives refreshes. Word reveal consumption is persisted **before** the word is displayed; refreshing an already revealed card does not reveal it again.
- Played word-pair IDs are kept in SessionStorage, with the currently persisted pair also excluded from a replay when possible.
- Browser storage is origin- and device-specific, not cryptographically private from anyone inspecting browser developer tools. Mr. White sends no data to a server. Fishbowl remembers the last name and a private room token locally, while its room state is stored server-side for up to 12 hours after the last gameplay mutation. Secret cards are deleted on completion; expired rooms are deleted by an alarm. Clearing browser storage may prevent reconnection.

## Routes and navigation

The app uses React Router's browser-history data router. Each game owns a route layout and can add its own child routes, including shareable room routes.

| Route | Screen |
| --- | --- |
| `/` | Homepage |
| `/mr-white` | Player and role setup |
| `/mr-white/play` | Active game (all turns/reveals/rounds stay on this path) |
| `/mr-white/results` | Finished game |
| `/fishbowl` | Create or join a room |
| `/fishbowl/room/:code` | Shared room: lobby, submissions, teams, play and results |

In-app Back during play opens the end-game confirmation. Back while a confirmation is open cancels it and stays on the current screen. Confirming early termination replaces the play route with results, so Back normally returns to setup. Refreshing a game restores its persisted state; direct play/results routes redirect safely when the required session is absent or in the wrong phase. An unfinished game cannot be revealed by visiting its results URL.

Fishbowl Back opens a leave-room confirmation rather than ending the shared game. Back while a dialog is open cancels it. Players reconnect using the invite on the same browser; only the host can terminate the shared game.

The navigation guard handles same-document SPA history. Browsers may leave the site entirely or close the tab without a custom confirmation; local session recovery protects against that case.

## Structure

```
src/
  components/        # Page shell, name autocomplete and confirmation dialog
  hooks/             # Reusable game navigation guard
  pages/             # Homepage
  games/mr-white/    # Pure game engine, typed data, word bank and UI
  games/fishbowl/    # Multiplayer screens and reconnecting WebSocket client
  lib/storage.ts     # Validated browser storage
  router.tsx         # Top-level routes and game route layouts
  App.tsx            # Router provider
  index.css          # Tailwind theme
shared/fishbowl.ts   # Typed multiplayer protocol
worker/              # Durable Object room server and game engine
tests/
```

## Deployment

The frontend production build is static. It has its own Cloudflare Worker configuration in `wrangler.jsonc`, which serves the Vite `dist` directory and falls back to `index.html` for client-side routes. The multiplayer API has a separate configuration in `wrangler.api.jsonc`. Keeping these separate prevents frontend Git deployments accidentally replacing the website with the API.

In Cloudflare Workers & Pages, select the **house-party-games** frontend Worker and configure its Git build:

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Deploy command | `npm run deploy:frontend` (or `npx wrangler deploy`) |
| Build variable | `VITE_FISHBOWL_API_URL` = the deployed API Worker URL |

Set the variable under **Settings → Build → Build variables and secrets**. It is a public, build-time Vite setting, not a runtime Worker secret. Trigger a fresh build after changing it. With Git integration enabled, pushes to main deploy the frontend. Node.js 24 works with the current dependencies.

The frontend Worker retains the legacy FishbowlRoom class export and existing migration tag to avoid deleting any Durable Object data created by earlier accidental API deployments. The frontend never invokes that class. Fishbowl uses the separately deployed API.

### Deploy the Fishbowl room server (Cloudflare Workers Free)

Keep your Cloudflare Workers account on the **Free plan**. SQLite-backed Durable Objects are available on Free; usage limits can cause requests to fail rather than incur paid overages. See [Durable Object pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) and [Workers limits](https://developers.cloudflare.com/workers/platform/limits/). Do not upgrade the account to a paid plan if you require a hard no-charge policy.

From the repository root, after `npm ci`:

```sh
npx wrangler login
npm run deploy:worker -- --var "ALLOWED_ORIGINS:https://YOUR-FRONTEND.workers.dev"
```

Replace the example with the actual frontend origin (no trailing slash). For a custom domain or multiple allowed origins, use a comma-separated list. The checked-in `wrangler.api.jsonc` declares the separate Worker and SQLite-backed Durable Object migration. Wrangler prints the deployed HTTPS Worker URL.

In the frontend Worker, open **Settings → Build → Build variables and secrets** and add this production build-time variable:

```text
VITE_FISHBOWL_API_URL=https://house-party-games-api.YOUR-SUBDOMAIN.workers.dev
```

Use the actual URL Wrangler prints, without a trailing slash. Trigger a fresh frontend build so Vite embeds that URL. No backend secrets should be put in `VITE_*` variables. To deploy updates to the Worker, run the same Wrangler command again; frontend Git deployment only updates the frontend.

For local development, start `npm run dev:worker` in one terminal and `npm run dev` in another. Vite proxies both HTTP and WebSocket traffic to the local Worker. If testing with phones via a LAN URL, configure the local Worker allowed origin to match the Vite LAN origin and expose the Vite dev server with `npm run dev -- --host`. The Worker can remain bound to localhost behind the proxy.

```sh
npm test                   # unit tests for both games
npm run typecheck:worker
npm run build
npm run test:integration   # requires a running local Worker on port 8787
```

The browser uses native WebSockets. Each code addresses a single Durable Object, which persists state in SQLite, validates player/host authority, projects only the active actor's card, and uses the WebSocket Hibernation API and server alarms. No per-second network timer polling. An anonymous public service can still exhaust free quotas; this is intended for casual groups, not a production anti-abuse or high-availability service.

Cloudflare Pages, GitHub Pages (public repo on GitHub Free) and Vercel Hobby (personal/non-commercial) are also frontend options, but Fishbowl still needs its room Worker. For Cloudflare Pages use `npm run build`, output `dist`, and Settings → Variables and Secrets for the build variable.

## Roadmap

- [x] Mr. White single-device game
- [x] Custom player counts, role counts, difficulty and word categories
- [x] One-time secret reveals, randomized speaking rounds, votes and guesses
- [x] Results, replay and refresh recovery
- [x] Fishbowl multi-device rooms, private cards, teams, timed turns and results
- [ ] More group games
- [ ] Optional offline/PWA caching and accessibility improvements
