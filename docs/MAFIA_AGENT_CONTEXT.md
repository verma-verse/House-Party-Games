# Mafia Game — Agent and Developer Context

> **Purpose:** Handoff context for future agents and developers working on the Mafia game in House Party Games. Read this before proposing or changing implementation.
>
> **Current status:** Requirements and architecture are being designed. The Mafia game has not been implemented. This context file and the player rulebook are documentation artifacts; they do not imply that the game is playable.

## 1. Project and repository

- Repository: verma-verse/House-Party-Games
- Default branch inspected: main
- Existing application: House Party Games, a collection of browser-based party games.
- Current games listed in README: Mr. White, Fishbowl and Who Am I?
- Planned new game: Mafia, to be added to this same repository.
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

Players are physically sitting together. Each person uses their own phone. The host's device is the only public speaker for narration, preventing echo and duplicate announcements.

Remote play is a future possibility and must not complicate the first version unnecessarily.

### Moderator-free principle

There is no human God. The backend controls game truth, role assignments, legal actions, timers, eliminations and victory checks.

The room creator is a normal player, not a privileged moderator. The host has only the agreed room/round controls:
- Propose game settings and timers before the game.
- Start the game after the required approvals.
- Press Proceed to next round to close discussion and resolve the votes.

The host must not gain access to private roles, night choices or investigation results by virtue of being host.

### Deterministic engine, authored narration

Do not use an LLM or an AI agent to decide game outcomes. Use a deterministic, testable game engine.

Keep narration separate from game rules:
- The engine emits structured events and authoritative state changes.
- A narration controller maps public events/phases to authored scripts.
- Only the designated host device plays public speech.
- Other devices receive state events and render private or public UI as authorized.

Private information must never be spoken by the narrator.

## 3. Character model and formal victory

Do not collapse a character into only a role and an alive/dead flag. Keep these independent concepts separate:
- Character role (Mafia, Villager, Detective, Doctor, Witch, Suicide Bomber).
- Formal faction/team classification.
- Informal allegiance (not collected or stored for Witch or Suicide Bomber).
- Ability status for the current turn/night (available, used, nullified, inactive, etc.).
- Life status.
- Formal win eligibility / contribution to victory calculation.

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

Witch and Suicide Bomber are optional. Each has a maximum count of one per game. Their use depends on player count; the exact player-count role-distribution table is not decided.

### Mafia

- All living Mafia members vote during the Mafia night turn.
- Select the target with the highest number of Mafia votes if there is a unique highest-voted target. This is plurality, not an absolute-majority requirement.
- A tie for the highest number of votes means no Mafia kill that night.
- Boss Mafia and its tie-breaking power are future scope.
- If Witch spells any Mafia member, the entire Mafia team's kill ability is nullified for that night.
- Mafia members still count as Mafia for victory calculations when nullified.

Open implementation detail: how missing Mafia votes at the action deadline affect plurality, and whether a unique top target in a nullified night is stored as the Mafia team's previous target. The intended consecutive-target rule says a submitted target counts even when the ability fails; apply that consistently once the Mafia ballot semantics are finalized.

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

Open rule: exact successful investigation result format is undecided (e.g. Mafia/not Mafia vs role information).

### Doctor

- Town character.
- Selects one player to protect from Mafia's kill.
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
  - Spell Witch: no effect is currently defined; self-targeting rules need confirmation.
- The spell disables the target's ability, not the effect of other abilities used on that target. Example: spell an ordinary player protected by Doctor; the save still works.
- Witch's informal allegiance is not recorded. Witch is counted as non-Mafia for parity and has no separate formal win.

### Suicide Bomber

- Optional; max one (maximum is the agreed design assumption).
- Character assigned at game start.
- Never wakes at night and has no night action.
- Once per game, during the discussion phase, can choose any other living player.
- The application immediately eliminates the Suicide Bomber and selected target and updates every player's screen.
- Suicide Bomber announces verbally to the in-person group. The application must not make a spoken detonation announcement.
- Check victory immediately after detonation. If the game continues:
  - Discussion remains open with its existing warning timer.
  - Remove the two eliminated players' votes.
  - Retain votes from all other living players.
  - Host still decides when to close discussion and resolve votes.
- Informal allegiance is not stored; count the character as non-Mafia for parity.

## 5. Agreed night sequence and action timing

The God calls these roles every night, in this exact order, irrespective of whether the role exists or has living holders:

1. Witch
2. Mafia
3. Detective
4. Doctor

Suicide Bomber is not part of the night sequence.

The narrator should announce:
- Everyone close their eyes / go to sleep.
- Each role wake-up and action instruction.
- The role go-to-sleep instruction after action completion.
- Everyone wake up / morning.
- Public night outcome.

### Active role window

The Night action duration is configured once in the game settings but applied separately to each active role operation. It is a hard deadline.

- A living eligible role holder gets the configured action window.
- No valid submitted action before the deadline means that ability does not take effect that night.
- When an action is submitted early, wait a brief confirmation interval, then narrate that the role should go to sleep and advance to the next role.
- Exact confirmation-interval duration is still undecided.
- Mafia is one collective stage in the role sequence, during which living Mafia members submit their votes.

### Absent or eliminated role

God still calls the character. If the role is not in the game or all holders of the role are eliminated:
- Do not grant a full action window.
- Use a random transition delay of 5–15 seconds.
- Do not accept an action during this delay.
- Continue to the next role.

The random delay is an intentional pacing/narration feature. The server must be authoritative about the transition; clients only display it.

### Night action resolution

Collect actions during the ordered turns and resolve night outcomes deterministically. Apply Witch's spell so the targeted ability is suppressed for that night. The public morning announcement must not disclose private role details or private investigation results.

## 6. Optional consecutive-night target restriction

This is a configurable rule chosen and approved before the game begins.

- If disabled, a night-action character may select the same target on consecutive nights, subject to other rules.
- If enabled, a character cannot select the same target they selected on the immediately preceding night.
- This applies to night abilities, including Witch, Detective, Doctor and the Mafia team's target.
- A target counts as selected even if the ability later fails or is nullified. This was explicitly decided for the Doctor and should be applied consistently.
- If no action/target was submitted on the preceding night, there is no submitted target from that night to block.
- Preferred UX: grey out the previous target in the selection UI and explain that the player selected them on the previous night. A textual warning is an acceptable alternative.
- The backend must validate the restriction and reject an invalid selection; never rely on client-side disabling alone.

Edge case to finalize: a Mafia plurality tie produces no unique team target. Decide whether any tied top targets or no target are stored for the next-night restriction.

## 7. Discussion, voting and host control

There is no separate Voting phase and no voting timer.

Discussion and voting run concurrently:
- When discussion begins, voting becomes available immediately.
- The discussion warning timer starts at the same time.
- The discussion timer is a warning only. Expiry announces that discussion time is over and players should move towards voting; it does not close discussion or voting.
- The host may proceed before or after the warning timer expires.
- The host's Proceed to next round action closes discussion/voting and triggers vote resolution.

### Public vote threshold (agreed)

A player is eliminated only if they have strictly more than half of the living players' votes.

Required threshold = floor(livingPlayers / 2) + 1.

Calculate the living-player count at the point the host closes discussion and vote resolution begins. This matters if Suicide Bomber detonates during discussion.

Examples:
- 8 living players: 5 votes required.
- 9 living players: 5 votes required.
- 10 living players: 6 votes required.

The highest vote count alone is not enough. If no candidate reaches the threshold, there is no elimination and the game continues to the next night unless a victory condition has been met.

Players may choose not to vote. No voting deadline exists.

Open ballot rules: whether votes can be changed before closure and whether self-voting is allowed.

### Suicide Bomber and existing votes

Detonation can happen any time while discussion is still open, including after votes have been cast. Remove votes submitted by the Suicide Bomber and the Bomber's target. Preserve votes from all other living players. The host later closes discussion as usual.

## 8. Timer settings and approval

At the start of the game:
- Host proposes Night action duration.
- Host proposes discussion warning duration.
- Every player must agree to the settings before the game starts.
- If settings change, approvals are invalidated and collected again.
- Settings are locked once the game starts.

There is no voting timer.

Open configuration details: allowable duration ranges/steps/defaults, how to handle players who disconnect or join during approval, and how a lack of unanimous approval is handled.

## 9. Narration and privacy

- Host's device is the only public audio output.
- All other player devices remain silent for narration.
- The MVP is for players physically together.
- No public narration may reveal role identity, private actions or Detective results.
- The Detective's nullification/investigation feedback is private UI, not spoken.
- Mafia and Doctor are not told when their abilities are nullified; their actions simply fail.
- Suicide Bomber's detonation is announced by the player, not spoken by the app.

Implementation note: browser text-to-speech with authored scripts is a reasonable MVP option. Audio permission, device selection, voice selection and playback recovery still need design. Never let the narration controller decide game outcomes.

## 10. Suggested implementation architecture (not yet approved as final)

Follow the patterns already present in Fishbowl, but keep Mafia independent:
- A game-specific frontend under src/games/mafia.
- Shared Mafia types, commands, events and snapshots under shared.
- A deterministic Mafia engine separate from worker/engine.ts (Fishbowl).
- A dedicated Mafia room/WebSocket handler, likely a separate Durable Object, so Mafia and Fishbowl room state and rules do not become coupled.
- Game-specific unit and integration tests.
- A separate API route namespace, such as /api/mafia/rooms, so Fishbowl routes remain unchanged.
- Extend the Cloudflare Durable Object migration/configuration deliberately if a new class is introduced. Preserve existing Fishbowl bindings and persisted room state.

Do not introduce PostgreSQL, Redis, Kafka or microservices for this MVP without a new requirement. The existing Cloudflare Workers and Durable Objects are already the repository's multiplayer platform.

Architecture is a proposal, not a coding authorization. The next work is to finish the open rules and turn this document into implementation-ready requirements before writing application code.

## 11. Security and correctness invariants

- Server is authoritative for roles, life state, phase, timers, actions, votes, elimination and victory.
- Never send all roles or private actions in a shared room snapshot.
- Private role and investigation data must be projected only to the entitled player.
- A client cannot submit an action outside its role's phase/window, after death, after timeout, or for a non-eligible target.
- Enforce the optional consecutive-target restriction server-side.
- A player may detonate only once, only while alive, and only during discussion.
- Detonation target must be another living player.
- Voting closes only when host requests round resolution; discussion timer expiry alone must not close voting.
- Public elimination threshold is strict majority of the living count at resolution, not plurality.
- Mafia night target is the unique plurality of Mafia votes; a top-vote tie means no kill.
- Repeated or retried commands must not cause duplicate eliminations or double resolution. Use action IDs/versioning or equivalent idempotent handling.
- Phase transitions and deadlines must survive Worker/room restarts using durable server-side state and alarms, not only browser timers.
- Host speaker output must not be duplicated on other devices.
- Private information must never be sent to the host speaker narration.

## 12. Outstanding decisions before implementation

1. Player minimum/maximum and role distribution by player count; when Witch and Suicide Bomber are added.
2. Detective's exact successful investigation result.
3. Whether players can change votes before host closure.
4. Whether self-voting is allowed.
5. Whether roles are revealed at elimination, at the end, or both.
6. Witch self-targeting and complete night-action target eligibility.
7. How target history behaves for a Mafia vote tie.
8. Handling of missing Mafia ballots and early completion of the Mafia stage.
9. Exact active-action confirmation interval after an early submission.
10. Timer ranges, steps, defaults and approval behaviour for disconnects.
11. Host-control fallback if host disconnects or is eliminated.
12. Exact narration scripts, audio permission and voice/device selection.
13. Whether game rematches reuse the room and how roles/timers are reconfigured.

Do not silently invent answers for these items. Capture a decision in the requirements and update both the player rulebook and this context before implementing dependent logic.

## 13. Future scope

- Boss Mafia with a tie-breaking vote.
- Additional optional characters.
- Remote play with players in different locations.
- Alternative narration voices or recorded audio.
- Spectator mode, game history and other enhancements.

Keep the character and ability model extensible, but do not implement future roles before their rules are agreed.
