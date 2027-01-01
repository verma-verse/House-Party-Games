# Mafia Game — Agent and Developer Context

> **Purpose:** Handoff context for future agents and developers working on the Mafia game in House Party Games. Read this before proposing or changing implementation.
>
> **Current status:** The initial Mafia implementation and the four game guides are merged into `main` (PR [#1](https://github.com/verma-verse/House-Party-Games/pull/1)). This document is the source of truth for the agreed Mafia behavior. The current narration design uses server-owned fixed announcement windows and independent per-device playback; older host-acknowledged narration behavior is superseded. CI does not replace manual cross-device/browser audio playtesting, and the game must not be described as production-ready until that is completed.

## 1. Project and repository

- Repository: verma-verse/House-Party-Games
- Default branch inspected: main
- Existing application: House Party Games, a collection of browser-based party games.
- Current games listed in README: Mr. White, Fishbowl and Who Am I?
- New game under implementation: Mafia, being added to this same repository.
- Product goal: replace the human moderator (commonly called God) with a deterministic online game engine and automated narrator, while allowing every human participant to play.

### Existing stack (read-only repository inspection)

| Area | Existing technology / convention |
| --- | --- |
| Frontend | React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Build | Vite |
| Routing | React Router |
| Backend | Cloudflare Workers |
| Real-time connection | WebSockets |
| Multiplayer room state | Cloudflare Durable Objects |
| Persistence for multiplayer room | Durable Object storage |
| Tests | Node test runner with TypeScript stripping; integration test uses WebSocket clients |

Useful existing files:
- README.md
- package.json
- src/router.tsx
- src/games/fishbowl/Fishbowl.tsx
- src/games/fishbowl/client.ts
- shared/fishbowl.ts
- worker/engine.ts
- worker/index.ts
- tests/fishbowl.test.ts
- tests/fishbowl.integration.mjs
- wrangler.api.jsonc
- wrangler.jsonc

Fishbowl is the closest architectural reference because it already supports rooms, player credentials, WebSockets, private state projection, server-authoritative commands, timers, reconnection and Durable Object storage.

Mr. White is a local pass-and-play game and is a useful reference for game-specific UI conventions, but Mafia is a real-time multiplayer game and should follow the Fishbowl multiplayer approach.

## 2. Scope and product principles

### MVP use case

Each person uses their own phone. Every device can play public game announcements independently through its local browser speech synthesis. At game start, the host's device has announcements enabled by default and all other players' devices are muted by default. Each player can change only their own device preference during the game.

People in the same physical room should use their judgment about how many devices have sound enabled to avoid duplicate audio and echo. Remote players can enable announcements on their own devices. No microphone or in-app voice-chat feature is part of this design.

### Moderator-free principle

There is no human God. The backend controls game truth, role assignments, legal actions, timers, eliminations and victory checks.

The room creator is a normal player, not a privileged moderator. The host has only the agreed room/round controls:
- Configure game settings and timers before the game, using choices agreed by the group offline.
- Start the game once all players in the room are ready.
- Press Proceed to next round to close discussion and resolve the votes.
- The host retains these controls after being eliminated.
- The host does not receive any private game information by being host.

The host must not gain access to private roles, night choices or investigation results by virtue of being host.

### Deterministic engine, authored narration

Do not use an LLM or an AI agent to decide game outcomes. Use a deterministic, testable game engine.

Keep narration separate from game rules:
- The engine emits structured events and authoritative state changes.
- A narration controller maps public events/phases to authored scripts.
- Each connected player device may play public speech according to its own local sound preference.
- The host starts with sound enabled; other players start muted. Host handover reapplies those defaults to the new and former host.
- Devices receive the same public events, but playback preference is local and is never sent to the server.

Private information must never be spoken by the narrator.

## 3. Character model and formal victory

Do not collapse a character into only a role and an alive/dead flag. Keep these independent concepts separate in the implementation:
- Character role (Mafia, Villager, Detective, Doctor, Witch, Suicide Bomber).
- Formal faction/team classification: Mafia, Town or Independent.
- Ability status: available, used, nullified, unused or inactive.
- Life status.
- Formal win contribution: Mafia or non-Mafia for parity calculation.
- Informal allegiance is not an application field and is never collected or stored for Witch or Suicide Bomber.

The shared Player model has separate `role`, `faction`, `abilityStatus`, `alive` and `winContribution` properties. Witch and Bomber are `INDEPENDENT` but contribute `NON_MAFIA`. Ability status is server-private: do not project it to the player when doing so would reveal to Mafia or Doctor that their action was nullified. Detective nullification is the intentional exception and appears as their own private investigation feedback.

Witch and Suicide Bomber do not have independent win conditions. Their informal allegiance is personal and is not an application field. The formal game ends with Town or Mafia winning.

### Victory calculation (agreed)

Let:
- M = number of living Mafia members.
- N = total number of living players.

Town wins when M = 0.

Mafia wins when M >= N - M. Every living non-Mafia character counts on the non-Mafia side for parity, including Witch and Suicide Bomber. This is a counting rule only; it does not formally make them Town-aligned.

Mafia ability nullification does not change a Mafia member's role or remove them from the Mafia count.

Check victory whenever the living-player set changes:
- Night resolution.
- Suicide Bomber detonation.
- Discussion vote resolution.

## 4. Agreed character rules

### Player count and configurable role distribution (agreed)

- Total players: minimum 5, maximum 30.
- Exactly 1 Doctor and exactly 1 Detective in every game.
- At least 1 Mafia member.
- At least 1 ordinary Villager must remain after role assignment.
- Witch: optional, maximum 1, available only with at least 7 total players.
- Suicide Bomber: optional, maximum 1, available only with at least 8 total players.
- Host configures the Mafia count and chooses whether to include Witch and Suicide Bomber.
- Remaining player slots are automatically assigned to ordinary Villagers.
- Validate Mafia count so at least one Villager remains: Mafia count must be at least 1 and no greater than total players minus Doctor, Detective, any selected Witch and Bomber, and one Villager.

The role configuration is entered by the host before the game. There is no role-approval vote in the application; the group agrees offline and the host enters the agreed settings.

### Mafia

- All living Mafia members vote during the Mafia night turn.
- Select the target with the highest number of Mafia votes if there is a unique highest-voted target. This is plurality, not an absolute-majority requirement.
- Mafia may vote for any living player, including themselves or another Mafia member. Self-targeting and teammate-targeting are allowed.
- A unique highest-voted target is selected even if that target has not received more than half of the Mafia votes.
- Missing Mafia votes are ignored; only votes submitted before the Mafia action stage closes are counted.
- If two or more targets tie for the highest number of submitted Mafia votes, Mafia makes no kill that night.
- If there is no submitted Mafia vote, there is no target and no kill.
#### Mafia collective discussion and finalization

The Mafia action stage uses the configured Night action duration as a hard discussion-and-finalization window.

- Every living Mafia member can vote for a living player using their own phone.
- Mafia members can discuss verbally while the stage timer is running.
- Submitted Mafia votes may be changed until the kill is finalized.
- The Mafia team receives a private live view of the submitted vote tally. Individual ballot ownership is not exposed to non-Mafia players.
- A **Finalize Kill** control is available only when there is a unique target with the highest submitted vote count (a unique plurality). An absolute majority is not required.
- Any living Mafia member may press Finalize Kill. The first valid finalization is atomic and locks the team decision; subsequent attempts are rejected/ignored.
- Under the literal “there is a most vote” rule, even one submitted vote can create a unique leader and enable finalization. There is no minimum quorum in this first implementation.
- If the top vote is tied, Finalize Kill remains disabled. If the tie remains when the timer expires, there is no kill that night.
- A unique leader is not automatically selected at timeout: a Mafia player must press Finalize Kill before the hard deadline. If nobody finalizes in time, there is no kill.
- After successful finalization, wait 3 seconds, narrate “Mafia, go to sleep”, then advance to Detective.
- If no votes are submitted, finalization is unavailable and there is no kill.
- Only submitted votes count; absent/disconnected Mafia members' missing votes are ignored at timeout.
- Record the unique finalized target for the optional consecutive-night restriction, even if Witch nullifies the kill. A tie, no votes, or an unfinalized plurality records no Mafia target.
- If Witch spells any Mafia member, the entire Mafia team's kill ability is nullified for that night. Mafia are not told; they still see and complete the normal team-vote flow.
- Mafia members still count as Mafia for victory calculations when nullified.
- Boss Mafia and its tie-breaking power are future scope.

Implementation interpretation to revisit if playtesting reveals a problem: no quorum means a single submitted ballot can be finalized when it is the only vote. Preserve this as a central rule/policy so a quorum can be introduced without rewriting the engine.

### Villager

- Town character.
- No night action.
- Participates in discussion and voting.

### Detective

- Town character.
- Chooses one player during the Detective night turn.
- Receives investigation feedback privately on their own device.
- If Witch has nullified the Detective, show a private nullification message instead of the investigation result.
- Never speak the result aloud.

- A successful investigation returns only one of two values: Mafia or Not Mafia.
- Detective may investigate themselves; the result is Not Mafia if the Detective is not Mafia.

### Doctor

- Town character.
- Selects one living player to protect from Mafia's kill; the Doctor may select themselves.
- If active protection targets Mafia's chosen target, that player survives.
- If Witch targets the Doctor, the protection fails silently; do not tell the Doctor their ability was nullified.
- If Witch targets the protected player, that does not nullify the Doctor; protection still works.

### Witch

- Optional; max one.
- Independent in the application model; never counted as Mafia.
- Wakes before Mafia every night.
- Chooses one player to spell per night.
- Spell lasts for the current night only.
- Spell only has effect when target has a night ability:
  - Spell any Mafia member: suppress the entire Mafia team's kill that night.
  - Spell Detective: suppress investigation; tell Detective privately that their powers were nullified.
  - Spell Doctor: suppress protection; fail silently.
  - Spell Villager or Suicide Bomber: no effect.
  - Spell Witch: Witch cannot target herself, so this target is invalid.
- The spell disables the target's ability, not the effect of other abilities used on that target. Example: spell an ordinary player protected by Doctor; the save still works.
- Witch's informal allegiance is not recorded. Witch is counted as non-Mafia for parity and has no separate formal win.

### Suicide Bomber

- Optional; max one (maximum is the agreed design assumption).
- Character assigned at game start.
- Never wakes at night and has no night action.
- Once per game, during the discussion phase, can choose any other living player.
- The application immediately eliminates the Suicide Bomber and selected target and updates every player's screen.
- Suicide Bomber announces verbally to the in-person group and thereby reveals their own role. The selected target's role remains hidden. The application must not make a spoken detonation announcement.
- Check victory immediately after detonation. If the game continues:
  - Discussion remains open with its existing warning timer.
  - Remove the two eliminated players' votes.
  - Retain votes from all other living players.
  - Host still decides when to close discussion and resolve votes.
- Informal allegiance is not stored; count the character as non-Mafia for parity.
- The Bomber may target any other living player, regardless of character.

## 5. Agreed night sequence and action timing

The night sequence is based on the roles configured in the game's assigned roster, in this order:

1. Witch — only when a Witch was included in this game.
2. Mafia — always included.
3. Detective — always included.
4. Doctor — always included.

A configured role is still announced even when every holder has been eliminated. A role that was never configured is skipped completely: no wake-up cue, no sleep cue and no inactive-role delay. Role existence is determined from the complete assigned roster, not the living-player set; action eligibility is determined from living eligible holders.

Suicide Bomber is not part of the night sequence.

The narrator should announce:
- Everyone close their eyes / go to sleep.
- Each configured role's wake-up and action instruction.
- The role go-to-sleep instruction after the action or inactive-role transition completes.
- Everyone wake up / morning.
- Public night outcome.

### Server-timed announcements and active role windows

Night progression is entirely server-authoritative. Speech playback is presentation only: no player device acknowledges narration, and no device can delay or start a game timer.

Every night follows these fixed timing rules:

1. The engine emits `NIGHT_STARTED` and enters an `opening` state for `NIGHT_START_BUFFER_MS = 3,000` ms. The public script tells everyone to close their eyes. This buffer occurs every night and separates the close-eyes cue from the first role call.
2. After the opening buffer, the engine finds the first role in the configured sequence. A role omitted from the assigned roster is skipped silently, with no wake cue, sleep cue or delay.
3. Every configured role enters `announcing` and emits `ROLE_WAKE`. Its fixed `ROLE_ANNOUNCEMENT_WINDOW_MS = 3,000` ms begins at the event timestamp. No action is accepted during this window.
4. At the end of that fixed window, if a living eligible holder exists, the server changes the stage to `active` and starts the full configured Night action duration from the server deadline. This happens whether the announcement was heard, muted, interrupted, unsupported or still playing on any device.
5. If the role was configured but all holders are eliminated, the server emits the role's `ROLE_SLEEP` event at the end of the wake-up window and starts the existing random 5–15-second inactive-role delay. The sleep announcement plays during this delay; it does not add another delay.
6. A valid Witch, Detective or Doctor action, and a successful Mafia Finalize Kill, immediately enter the existing 3-second `confirming` interval and emit `ROLE_SLEEP` at its start. When the interval ends, the next configured role's wake-up window begins.
7. If an active role's action deadline expires without a valid action, the engine uses the same 3-second sleep/confirmation interval. Mafia still needs an explicit Finalize Kill before its action deadline; a plurality alone is not enough.
8. After the Doctor's transition completes, night actions resolve and the morning/discussion events are emitted.

The opening buffer, role announcement windows, action deadlines, confirmation windows and inactive-role delays are stored as server timestamps and advanced by Durable Object alarms. Client countdowns are visual only. Each new audio window begins when the server actually publishes its announcement, so a delayed Worker alarm cannot consume the window before clients hear it. Role action deadlines are then measured from the end of that window; actions received after a server deadline are rejected.

The first-night close-eyes phrase combines the former game-start and night-start announcements. Do not speak both `GAME_STARTED` and `NIGHT_STARTED` as separate opening cues.

### Configured but eliminated role

God still calls the character if that role was included in the assigned roster. After the wake-up prompt completes:
- Do not grant a full action window.
- Use a random transition delay of 5–15 seconds.
- Do not accept an action during this delay.
- Continue to the next configured role.

A role that was not included in the roster is skipped immediately with no public call and no delay. The server remains authoritative about each transition; clients only display it.

### Night action resolution and Detective feedback

Collect actions during the ordered turns and resolve night outcomes deterministically. Apply Witch's spell so the targeted ability is suppressed for that night.

When the Detective submits a target, the server immediately evaluates the target and privately updates the Detective's own snapshot with exactly one of:
- `MAFIA`
- `NOT_MAFIA`
- `NULLIFIED` (with private nullification feedback when Witch targeted Detective).

The result is available before the Doctor's turn and before end-of-night resolution. It is never emitted as a public event and is never spoken by narration. The existing end-of-night nullification handling remains a fallback for a Detective who was spelled but did not submit a target. The public morning announcement must not disclose private role details or investigation results.

## 6. Optional consecutive-night target restriction

This is a configurable rule chosen and approved before the game begins.

- If disabled, a night-action character may select the same target on consecutive nights, subject to other rules.
- If enabled, a character cannot select the same target they selected on the immediately preceding night.
- This applies to night abilities, including Witch, Detective, Doctor and the Mafia team's target.
- A target counts as selected even if the ability later fails or is nullified. This was explicitly decided for the Doctor and should be applied consistently.
- If no action/target was submitted on the preceding night, there is no submitted target from that night to block.
- Preferred UX: grey out the previous target in the selection UI and explain that the player selected them on the previous night. A textual warning is an acceptable alternative.
- The backend must validate the restriction and reject an invalid selection; never rely on client-side disabling alone.

If Mafia has a unique plurality target, record it for the next-night restriction even if Witch nullifies the kill. If Mafia has a top-vote tie or no submitted votes, no unique target is recorded and no Mafia target is blocked on the next night.

## 7. Discussion, voting and host control

There is no separate Voting phase and no voting timer.

Discussion and voting run concurrently:
- When discussion begins, voting becomes available immediately.
- The discussion warning timer starts at the same time.
- The discussion timer is a warning only. Expiry announces that discussion time is over and players should move towards voting; it does not close discussion or voting.
- The host may proceed before or after the warning timer expires.
- The host's Proceed to next round action closes discussion/voting and triggers vote resolution.

### Public vote threshold (agreed)

A player is eliminated only if they have strictly more than half of the living players' votes. Public discussion votes may be changed any time before the host closes discussion. Self-voting is allowed.

Required threshold = floor(livingPlayers / 2) + 1.

Calculate the living-player count at the point the host closes discussion and vote resolution begins. This matters if Suicide Bomber detonates during discussion.

Examples:
- 8 living players: 5 votes required.
- 9 living players: 5 votes required.
- 10 living players: 6 votes required.

The highest vote count alone is not enough. If no candidate reaches the threshold, there is no elimination and the game continues to the next night unless a victory condition has been met.

Players may choose not to vote. No voting deadline exists.

### Suicide Bomber and existing votes

Detonation can happen any time while discussion is still open, including after votes have been cast. Remove votes submitted by the Suicide Bomber and the Bomber's target. Preserve votes from all other living players. The host later closes discussion as usual.

## 8. Timer configuration

At the start of the game, the host enters the settings agreed by the group offline. The application does not run a timer-approval vote.

| Setting | Allowed range | Default |
| --- | --- | --- |
| Night action duration | 10–45 seconds | 30 seconds |
| Discussion warning duration | 1–5 minutes | 2 minutes |

The host may enter any value in the range; there are no preset increments. There is no voting timer. Timer and role settings are locked once the game starts. Any settings change in the lobby clears every player's ready status; all players must mark ready again.

The consecutive-night target restriction is another configurable pre-game setting. The host records the group's offline decision. When enabled, the previous night's selected target is greyed out or clearly marked in the UI and server-side validation rejects repeat selection.

## 9. Narration and privacy

- Every connected player device can play public announcements locally when that device's sound preference is enabled.
- At game start the host is enabled by default and all other players are muted by default. Preferences are per-device, not room settings, and can be changed at any time during the game.
- A player who enables sound hears future announcements only; old events are not replayed.
- Players may be together in person or connected remotely. Announcements play locally on each opted-in device; the app does not stream synthesized audio into Zoom/Meet. Remote players may use headphones to avoid echo.
- No public narration may reveal role identity, private actions or Detective results, except that the Suicide Bomber voluntarily reveals their own role when announcing a detonation.
- At game end, reveal every player's role. Other eliminated players' roles remain hidden until the game ends.
- The Detective's nullification/investigation feedback is private UI, not spoken. A valid Detective selection is evaluated immediately and appears only in that Detective's own snapshot.
- Server timers never wait for speech playback or a client acknowledgement. Each night has a 3-second close-eyes buffer, followed by a fixed 3-second window for every configured role's wake-up instruction. The action timer starts at the end of that server window.
- Mafia and Doctor are not told when their abilities are nullified; their actions simply fail.
- The Suicide Bomber's own role is publicly revealed at detonation because they announce themselves; the target's role remains secret.
- Suicide Bomber's detonation is announced by the player, not spoken by the app.

Implementation note: browser text-to-speech with authored scripts is the MVP. Each device owns its local playback queue and preference. Priority 1 events are `NIGHT_STARTED`, `ROLE_WAKE` and `ROLE_SLEEP`; they immediately interrupt lower-priority informational speech and discard stale queued informational speech on that device. Ordinary morning, elimination, discussion, warning and result announcements use lower priority and must never delay game progression. Never let the narration controller decide game outcomes. Browser audio-permission recovery and voice/language selection remain separate UX concerns.

## 10. Host continuity, reconnection and rematches

### Host authority and handover

- The host remains an ordinary player and retains the Proceed to next round control after being eliminated.
- If the host disconnects, allow 30 seconds for reconnection to the same player identity.
- If they reconnect within 30 seconds, they retain host authority.
- At expiry, transfer host responsibilities to the earliest-joined eligible connected player.
- If nobody else is connected at expiry, leave the room temporarily hostless. The first eligible player to reconnect can claim host.
- A former host whose grace period expired is excluded from becoming host again until the next game, even when no successor was connected at the deadline.
- A former host who reconnects after handover returns as an ordinary player until the next game.
- On host handover, the new host device defaults to announcements enabled and the former host device defaults to muted. The host has no exclusive narration or timer responsibility.

### Disconnection, absentees and room expiry

- Players can reconnect using their existing room session/player identity. The UI includes automatic reconnect plus a manual Reconnect now control.
- A disconnected player is not automatically eliminated; they remain an absentee. If an action deadline expires while they are absent, their ability is unused.
- Connected rooms remain alive. When nobody is connected, the current implementation expires the room after 12 hours without room activity. This is an initial operational default, not a user-selected game rule.
- During setup, an absent player does not have to be ready for the connected group to start. The initial UI also lets the host remove an absent player; keeping that control is still a product decision.

### Rematches and between-game membership

- A finished game can be replayed in the same room with the same room code but a fresh game identity.
- Reset game settings to defaults, player readiness, roles, abilities, prior targets, and former-host exclusions.
- Players may leave or join between games, including after GameOver but before the rematch starts.
- Retain the host between games unless they leave. If they leave, transfer host to the earliest-joined connected player; if nobody is connected, the room remains hostless until an eligible player reconnects.

## 11. Implementation architecture

Use the existing Fishbowl multiplayer implementation as the platform reference, but keep Mafia isolated from Fishbowl game rules and persisted state.

### Target structure

- `shared/mafia.ts`: shared role, settings, room, snapshot, command and server-message types.
- `worker/mafia-engine.ts`: deterministic, side-effect-light game rules and state transitions.
- `worker/mafia-room.ts`: Mafia Durable Object room handler, WebSocket authentication, persistence, alarms, host handover and private state projection.
- `worker/index.ts`: add an independent `/api/mafia/rooms` route and export the Mafia Durable Object.
- `wrangler.api.jsonc`: add a new Durable Object binding and migration without renaming or changing existing Fishbowl/Who Am I bindings.
- `src/games/mafia/`: lobby, setup, role reveal, night action, discussion, results and rematch UI.
- `src/games/mafia/narration/scripts.ts`: authored public narration phrases kept separate from game logic.
- `src/games/mafia/narration/controller.ts`: per-device browser SpeechSynthesis playback adapter with cancellation support. Recorded audio and voice/language selection remain future work.
- `src/games/mafia/client.ts`: uses the existing shared multiplayer client with the `mafia` API namespace. The room page supports auto-reconnect and a manual reconnect action.
- `tests/mafia-engine.test.ts`: deterministic unit tests for role distribution, fixed server-owned night windows, Mafia finalization/timeouts, nullification, parity, target restrictions, Bomber, discussion majority, host continuity and rematches.
- `tests/mafia-narration.test.ts`: verifies public narration wording and time-critical priority classification.
- `tests/mafia.integration.mjs`: WebSocket integration coverage for room creation/join, five clients, ready/start, private role assignments, role leakage and server-timed night announcements.
- `.github/workflows/ci.yml`: GitHub Actions verification for frontend/Worker typechecks, unit tests and production frontend build.

### State machine

The implemented high-level phases are:

`LOBBY -> NIGHT -> DISCUSSION -> GAME_OVER`

The night sub-state first enters `OPENING` for a 3-second close-eyes buffer, then iterates configured roles in the order `WITCH -> MAFIA -> DETECTIVE -> DOCTOR`. A role omitted from the assigned roster is skipped without narration or delay. Each configured role enters `ANNOUNCING` for a fixed 3-second server window; at its end, the engine starts the role's configured action deadline or, when every holder is eliminated, emits the sleep cue and starts the 5–15-second inactive-role delay. A valid action or action timeout enters a 3-second `CONFIRMING` transition that emits the role sleep cue at its start. The next role's announcement begins when that transition ends. After discussion resolution, transition to `GAME_OVER` if a team has won; otherwise begin the next `NIGHT`. A completed game can transition to `LOBBY` for a rematch within the same room code with a fresh game ID.

There is no separate voting phase. Discussion and town voting are concurrent. Host's Proceed to next round command closes discussion and resolves votes.

Mafia's sub-flow is:

`TEAM_DISCUSSION_AND_VOTING -> FINALIZE_KILL_AVAILABLE` (only when there is a unique plurality) `-> KILL_FINALIZED -> 3_SECOND_CONFIRMATION -> DETECTIVE_TURN`.

A tied top vote or no votes keeps finalization unavailable. Timeout without manual finalization yields no kill. The current implementation has no quorum: even one submitted ballot can be a unique leader and allow finalization. Mafia members can change their votes until any living Mafia member finalizes.

### Server authority, projection and time

- Server owns the canonical game state, random role assignment, all timers, action deadlines, vote resolution, target restrictions and victory checks.
- `NIGHT_STARTED`, `ROLE_WAKE`, `ROLE_SLEEP`, action deadlines and transition timestamps are advanced by the server. No narration-completion command exists; clients never start or extend these timers locally.
- Timers must survive Worker restarts using Durable Object storage and alarms; client clocks are presentation-only and derive from server timestamps.
- Public snapshots, player-private snapshots and host controls are separate projections. The host must not receive full secret state simply because they are host.
- Each device independently plays public narration when its local sound preference is enabled. The host defaults on and other players default off; host handover reapplies those defaults.
- Use an explicit room/game identifier so rematches reset game state without changing the room code.

### Narration

Use a separate scripts file and controller:
- Structured public engine events drive authored narration; scripts never decide game outcomes.
- Time-critical priority events are `NIGHT_STARTED`, `ROLE_WAKE` and `ROLE_SLEEP`. They interrupt currently playing lower-priority speech and discard queued lower-priority items so they are spoken immediately.
- Lower-priority informational events include morning/outcome, public elimination, discussion start, discussion warning, no-elimination and game-over announcements. They may queue locally, but can never delay the server's phase transitions or action timers.
- Each device has its own playback queue and sound preference. The host defaults to enabled when the game starts; every other player defaults to muted. Preferences are local and never sent to the Worker.
- Enabling sound during a game starts with future public events only. Do not replay the event history or the currently active announcement.
- On host handover, the new host defaults to enabled and the former host defaults to muted. The host does not own or acknowledge narration.
- Private results (Detective investigation/nullification, role cards and private actions) are never passed to the public narrator.
- Suicide Bomber announces their own detonation verbally; the app does not speak a detonation announcement.

### Current implementation inventory

The first implementation is present in these files:

- `src/data/gameGuides.ts`: player-facing How to Play content for Mr. White, Fishbowl, Who Am I? and Mafia. Keep the guides aligned with the corresponding `docs/games/*.md` rule documents and game behavior.
- `src/pages/HowToPlayPage.tsx`: shared responsive guide page, including section navigation and the Play action.
- `src/pages/HomePage.tsx`: game cards link to their corresponding How to Play guide.
- `src/router.tsx`: `/how-to-play/:gameId` guide route.
- `tests/game-guides.test.ts`: checks guide completeness, valid play destinations, table consistency and game-specific rules/characters/modes.
- `shared/mafia.ts`
- `worker/mafia-engine.ts`
- `worker/mafia-room.ts`
- `src/games/mafia/Mafia.tsx`
- `src/games/mafia/client.ts`
- `src/games/mafia/narration/scripts.ts`
- `src/games/mafia/narration/controller.ts`
- `tests/mafia-engine.test.ts`
- `tests/mafia.integration.mjs`

Verification status:
- Passed on commit `c67a9f2eafcd4b8b271839b132e2b0c8c9e6d6a9` (GitHub Actions run [#53116565673](https://github.com/verma-verse/House-Party-Games/actions/runs/53116565673)):
  - `npm run typecheck` — passed.
  - `npm run typecheck:worker` — passed.
  - `npm test` — 55 passed, 0 failed.
  - `npm run test:integration:mafia` — passed against a local Wrangler Worker using five WebSocket clients; verifies room creation/join, lobby readiness, start, role distribution and role privacy.
  - `npm run build` — passed.
- Follow-up validation for the Mafia night-flow changes passed on commit `9d6620d407f36a628f657b8da3d442e64d379a1c` (GitHub Actions run [#53130860712](https://github.com/verma-verse/House-Party-Games/actions/runs/53130860712)):
  - `npm run typecheck` — passed.
  - `npm run typecheck:worker` — passed.
  - `npm test` — 58 passed, 0 failed.
  - `npm run test:integration:mafia` — passed against a local Wrangler Worker using five WebSocket clients; the then-current version verified the host's event-ID-based wake-up narration acknowledgement started the role timer. This historical behavior is superseded by server-owned announcement windows.
  - `npm run build` — passed.
- Still needed: manual multi-device playtesting and a deployment/staging smoke test. The integration test does not cover every night/discussion/Bomber/host-handover scenario or real browser speech playback across devices.
- CI's `npm ci` reported 3 high-severity dependency audit findings, and the Node runtime emitted a `url.parse()` deprecation warning from the toolchain. Review both separately; do not run `npm audit fix --force` without checking the upgrade impact.

The CI runs verify the current build and the covered local room workflows. They do not prove production deployment, cross-device audio behavior or a complete real-world game.

### Deployment constraints

Do not introduce PostgreSQL, Redis, Kafka or microservices for this MVP. Use Cloudflare Workers and Durable Objects already present in the repository. Preserve all existing game routes, room classes, namespace bindings, storage keys and behaviour.

## 12. Security and correctness invariants

- Server is authoritative for roles, life state, phase, timers, actions, votes, elimination and victory.
- Never send all roles or private actions in a shared room snapshot.
- Private role and investigation data must be projected only to the entitled player.
- A client cannot submit an action outside its role's phase/window, after death, after timeout, or for a non-eligible target.
- Enforce the optional consecutive-target restriction server-side.
- A player may detonate only once, only while alive, and only during discussion.
- Detonation target must be another living player.
- When the Bomber detonates, remove ballots submitted by the Bomber and the Bomber's target; retain ballots cast by all other living players, even if they target one of the two eliminated players.
- Voting closes only when host requests round resolution; discussion timer expiry alone must not close voting.
- Public elimination threshold is strict majority of the living count at resolution, not plurality.
- Mafia night target is the unique plurality of Mafia votes; a top-vote tie means no kill.
- Repeated or retried commands must not cause duplicate eliminations or double resolution. Use action IDs/versioning or equivalent idempotent handling.
- Phase transitions and deadlines must survive Worker/room restarts using durable server-side state and alarms, not only browser timers.
- Each player's local narration preference must not be broadcast or treated as game state.
- Private information must never be sent to public narration.

## 13. Remaining product/operational details

The core game rules and main implementation architecture are settled. Keep these details configurable or isolated while implementation proceeds:

1. Exact narration phrase catalogue, voice/language, recording format and browser audio-permission recovery. The announcement timing and priority policy are settled.
2. Whether the UI should visually discourage Detective self-investigation (the allowed action returns Not Mafia).
3. Whether the host should retain the initial UI control to remove an absent player during setup. Absent players currently do not block the connected group from starting.
4. Exact room idle TTL and cleanup policy. The current implementation uses a 12-hour idle expiry after all clients disconnect; this is an operational default.
5. Visibility of town discussion ballots before resolution (private ballots versus public ballot display). Do not expose ballot details accidentally; make projection explicit.
6. Mafia quorum is intentionally zero in the initial interpretation: any unique plurality, even a single submitted ballot, enables Finalize Kill. Revisit only if playtesting or a new explicit decision changes it.

The exact phrase catalogue and audio selection must not block engine work. The Mafia vote rule above is an implementation interpretation of “Finalize Kill is enabled when there is a most vote”; keep the quorum policy centralized for easy adjustment.

## 14. Future scope

- Boss Mafia with a tie-breaking vote.
- Additional optional characters.
- Remote play with players in different locations.
- Alternative narration voices or recorded audio.
- Shared audio routing into third-party meeting platforms; for now, announcements play locally on each opted-in device.
- Spectator mode, game history and other enhancements.

Keep the character and ability model extensible, but do not implement future roles before their rules are agreed.
