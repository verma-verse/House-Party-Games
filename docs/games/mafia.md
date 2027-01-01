# Mafia

> **Status: MVP implementation in progress.** This document records the player-facing rules for Mafia in House Party Games. A few product details are still open and are listed at the end.

## 1. Overview

Mafia is a social-deduction party game. Players receive secret characters, then work to identify and eliminate the opposing team while keeping their own identity hidden.

The application replaces the human moderator (often called the God). It assigns characters, runs the night sequence, collects secret actions, manages discussion and voting, resolves eliminations, checks the winning team, and narrates public instructions.

The first version is designed for people physically sitting together:

- Each player uses their own phone to see their private role and submit actions.
- The room host is also a player. Creating a room does not make someone the God or give them access to secret roles.
- The host's device is the only device that plays the public narration, preventing duplicate audio and echo.
- Everyone else's device displays the relevant game updates.
- Private information, including a Detective's result, is shown only on the relevant player's device and is never read aloud.

Remote play is a possible later extension, not part of the first version.

## 2. Teams, objectives and victory

There are two formal game outcomes: **Town victory** and **Mafia victory**. Witch and Suicide Bomber do not create separate winning teams or independent game endings.

### Town

Town wins when every Mafia member has been eliminated.

### Mafia

Mafia wins when the number of living Mafia members is equal to or greater than the number of living non-Mafia players.

For this calculation, every living non-Mafia character counts on the non-Mafia side, including Villagers, Detective, Doctor, Witch and Suicide Bomber. Witch and Suicide Bomber are therefore counted as Villagers for parity only; this does not make either character formally Town-aligned.

The calculation is based on living players. A Mafia member remains part of the Mafia count even when their night ability has been nullified.

## 3. Characters

A game has 5–30 players. Every game has exactly one Doctor and one Detective, and at least one Mafia member and one ordinary Villager. The host configures the Mafia count and whether to include Witch and Suicide Bomber. The remaining players become Villagers.

- Witch is optional, limited to one, and can be included only with at least 7 players.
- Suicide Bomber is optional, limited to one, and can be included only with at least 8 players.
- Doctor and Detective are each fixed at exactly one.
- The configured Mafia count must leave at least one Villager after all other roles are assigned.
- The maximum Mafia count is therefore the total player count minus Doctor, Detective, any selected Witch and Suicide Bomber, and one required Villager.

The host chooses these settings before starting the game.

### Mafia

**Team:** Mafia  
**Night ability:** Participate in the Mafia team's target selection.

Mafia receives the configured Night action duration to discuss, vote and finalize one target. Each living Mafia member votes on their own phone. The team sees a private live tally while the timer is running.

- Mafia members may vote for any living player, including themselves or another Mafia member.
- Mafia members may change their vote until a kill is finalized.
- A **Finalize Kill** button becomes available when one target has a unique highest number of votes. This is a plurality decision; an absolute majority is not required.
- Any living Mafia member may press Finalize Kill. The first valid click locks the decision for the whole team.
- There is no minimum quorum in the initial rule: even one submitted vote can create a unique highest vote and enable Finalize Kill.
- A tie for the highest vote keeps the button disabled. If the timer expires while the top vote is tied, no kill happens.
- A unique leader is not automatically selected at timeout. A Mafia member must press Finalize Kill before the hard deadline. If nobody finalizes in time, no kill happens.
- After finalization, the game waits 3 seconds, announces that Mafia should go to sleep, and wakes the Detective.
- Missing votes are ignored.
- A finalized unique target is recorded for the consecutive-night target restriction, even if Witch later nullifies the kill. A tie, no votes or a unique leader that was never finalized does not record a target.
- If Witch casts her spell on any Mafia member that night, the entire Mafia team's kill ability is nullified. The team still follows the normal voting/finalization flow and is not told the spell occurred.
- Mafia members still count as Mafia for victory calculations when their ability is nullified.
- A future Boss Mafia character may provide a tie-breaker, but that character is not part of the current rules.

**Important design note:** because there is no quorum, a single submitted ballot can be finalized if it is the only vote. This is the initial interpretation of “Finalize Kill is enabled when there is a most vote” and may be revisited after playtesting.

### Villager

**Team:** Town  
**Night ability:** None.

Villagers use discussion and voting to identify and eliminate Mafia members. They have no private night action.

### Detective

**Team:** Town  
**Night ability:** Investigate one player.

The Detective chooses a player during the Detective's night turn and receives one of two results privately on their own device: **Mafia** or **Not Mafia**. The Detective may investigate themselves; the result will be Not Mafia if the Detective is not a Mafia member.

If Witch has nullified the Detective that night, the Detective is privately told that their powers have been nullified instead of receiving an investigation result. This information is never spoken aloud.

### Doctor

**Team:** Town  
**Night ability:** Choose one player to protect from the Mafia kill.

If the Doctor's protection is active and the protected player is selected by Mafia, that player survives the night. The Doctor may protect themselves.

If Witch casts her spell on the Doctor, the Doctor's protection does not work that night. The Doctor's action simply fails; the application does not tell the Doctor that Witch nullified the ability.

Witch must target the Doctor to nullify the Doctor's power. Spelling the person the Doctor is protecting does not disable the Doctor: the protection still works on that person.

### Witch

**Team:** Independent character; not counted as Mafia.  
**Maximum:** One.  
**Night ability:** Cast one spell per night.

Witch wakes before Mafia. Each night, Witch selects one player to spell. The spell lasts for that night only.

The spell has an effect only when its target has a night ability:

| Witch's target | Effect that night |
| --- | --- |
| Any Mafia member | The entire Mafia team loses its ability to kill. No Mafia target is eliminated that night. |
| Detective | The Detective's investigation is nullified. The Detective receives a private nullification message instead of an investigation result. |
| Doctor | The Doctor's protection is nullified. If Mafia selected the Doctor's intended save target, that player dies. The Doctor is not told that the power was nullified. |
| Villager | No effect. |
| Suicide Bomber | No effect. |
| Witch | No effect is currently defined. |

**Important distinction:** Witch nullifies the target character's power, not the effects of powers used on the target. For example, if Witch spells an ordinary Villager whom the Doctor protects, the Doctor still saves that Villager.

Witch cannot target herself. She may otherwise target another living player. Witch is not counted as Mafia. For parity, she is counted among living non-Mafia players (the Villager side of the calculation).

### Suicide Bomber

**Team:** Independent character; not counted as Mafia.  
**Maximum:** One.  
**Night ability:** None.  
**Discussion ability:** Once per game, eliminate themselves and one other living player.

Suicide Bomber receives their character at the beginning of the game and does not wake during the night sequence.

During discussion, Suicide Bomber may:

1. Open the action on their phone.
2. Select any other living player, regardless of that player's character.
3. Confirm the detonation.
4. Announce verbally to the group that they are taking someone with them.

When the Suicide Bomber announces the detonation, they reveal their own character to the group. The application immediately eliminates the Suicide Bomber and the selected player and updates every player's screen. The selected player's role remains hidden. The application does not make a spoken detonation announcement.

After detonation:

- The game immediately checks whether Town or Mafia has won.
- If the game continues, discussion resumes with the remaining living players and the existing discussion warning timer.
- Votes submitted by the Suicide Bomber and their target are removed.
- Votes from all other living players are retained, even when a retained ballot points at the Bomber or the Bomber's target. A ballot for an already eliminated player cannot eliminate that player a second time.
- The host can later proceed to resolve voting as usual.

The ability can be used only once. Suicide Bomber must select another living player. For parity, Suicide Bomber is counted among living non-Mafia players (the Villager side of the calculation).

## 4. Game setup and configuration

Players join a room from their own devices. The room creator is the host, but remains an ordinary player for character and victory purposes.

Before the game starts, the host configures the game. The group discusses the role distribution, timer values and optional consecutive-night target restriction offline; the host enters the group's agreed choices in the application. The application does not run a separate timer-approval vote.

Players mark themselves ready in the lobby. The game can start when every connected player is ready and there are 5–30 players in the room. A disconnected player remains an absentee and does not have to be ready for the connected group to start.

Any change to game settings clears everyone's ready status, so all connected players must mark ready again.

The initial interface also gives the host a way to remove an absent player during setup. Whether this should remain a host option is still a product decision. Once started, the role distribution and timer settings are locked for that game.

The host enters these timer settings at game setup:

| Setting | Allowed range | Default | Meaning |
| --- | ---: | ---: | --- |
| Night action duration | 10–45 seconds | 30 seconds | Hard deadline for each active character's night operation. The same configured duration applies separately to Witch, Mafia, Detective and Doctor when that role has a living, eligible actor. |
| Discussion warning duration | 1–5 minutes | 2 minutes | Warning timer that starts when discussion starts. It does not close discussion or voting. |

The host may enter any value within the allowed range; there are no preset increments. There is **no voting timer**.

If an active character does not submit an action before their hard night deadline, that ability does not take effect that night.

When Witch, Detective or Doctor submits a valid action, the game waits 3 seconds, tells that character to go to sleep, and proceeds to the next character. Mafia uses the full configured action window for discussion, voting and manual finalization; it does not end early just because everyone has voted. After Finalize Kill is pressed, the game waits 3 seconds, tells Mafia to go to sleep, and proceeds. If the timer expires without finalization, there is no Mafia kill.

If a role is absent from the game or all holders of that role are eliminated, the God still calls that role. The game uses a short, randomized transition delay of 5–15 seconds rather than the full action window. No action is accepted during this delay.

## 5. Night sequence

The God follows this fixed order every night:

1. Witch
2. Mafia
3. Detective
4. Doctor

The God calls every role in this sequence whether or not that role is present in the game. Suicide Bomber is not part of the night sequence.

For an active role, the God asks the character to wake up and perform their action. The game accepts only valid actions from living players who have the relevant role and only during that role's action window.

When the action is submitted, the game waits for the brief confirmation interval, tells the character to go to sleep, and moves to the next role. If the action window expires without a valid selection, the ability is unused that night.

For a role that is absent or has no living holder, the God still makes the call and the application waits for a random 5–15 second transition delay. No action can be taken.

After Doctor's turn, the night actions are resolved and the God announces that morning has arrived. The public announcement reports the outcome without revealing private role information or a Detective's result.

## 6. Night-action resolution and restrictions

Night actions are collected during their respective turns and resolved by the game engine. The engine, not the players' devices, determines whether an action is valid and what effect it has.

Witch's spell is applied to the relevant ability for that night. The other night actions are then resolved with the appropriate powers enabled or nullified.

### Optional consecutive-night target restriction

At the beginning of the game, the group can choose whether to enable the consecutive-night target restriction.

- **Disabled:** A character may select the same target on consecutive nights, subject to other game rules.
- **Enabled:** A character with a night ability cannot select the same target they selected on the immediately preceding night.
- If Mafia has a unique plurality target, that target is recorded even if Witch nullifies the kill. If Mafia has a tie for the highest votes, no unique target was selected and no Mafia target is blocked on the next night.

When the restriction is enabled, the previous night's target should be visibly unavailable in the interface, preferably greyed out, with an explanation that the character selected that person on the previous night. The server must also enforce the restriction; changing or bypassing the interface must not allow an invalid selection.

A submitted target counts for this restriction even if the ability later fails or is nullified. The rule applies to the night action, not just to a successful outcome.

## 7. Morning, discussion and voting

After night resolution, the God announces morning and the application begins the discussion phase.

**Voting becomes available as soon as discussion begins.** Discussion and voting are concurrent; voting is not a separate timed phase.

### Discussion warning timer

The discussion warning timer starts when discussion starts.

When it expires, the God announces that discussion time is over and players should move towards voting. This is only a warning:

- Discussion is not automatically closed.
- Voting remains available.
- There is no voting timer.
- The host can proceed before or after the warning timer expires.

### Host-controlled resolution

The host has a **Proceed to next round** control. When the host presses it:

1. Discussion and voting are closed.
2. Submitted votes are locked and counted.
3. The elimination threshold is checked.
4. The result is announced and the eliminated player's status is updated, if an elimination occurs. A player's role is not revealed at elimination. The exception is the Suicide Bomber, who reveals their own role when announcing their detonation.
5. The game checks the victory conditions.
6. If there is no winner, the next night begins.

The host's control over this transition does not give the host access to secret roles or private actions. The host remains a player.

### Vote and elimination rule

A living player may cast a vote during discussion. A separate voting deadline does not exist.

A player is eliminated only when they receive **strictly more than half of the living players' votes**, using the number of living players when the host closes discussion and resolves the round.

Required votes:

| Living players at resolution | Votes required to eliminate |
| ---: | ---: |
| 4 | 3 |
| 5 | 3 |
| 6 | 4 |
| 7 | 4 |
| 8 | 5 |
| 9 | 5 |
| 10 | 6 |
| 11 | 6 |
| 12 | 7 |

The most-voted player is not automatically eliminated. If no player reaches the threshold, nobody is eliminated and the game proceeds to the next night unless a victory condition has already been met.

Players may choose not to vote. They may change their vote any time before the host closes discussion. Self-voting is allowed.

### Suicide Bomber during discussion

Suicide Bomber can detonate at any time while discussion remains open, including after some players have voted. The detonation immediately eliminates the two affected players. Their votes are removed; other living players' votes remain. The host still controls when discussion closes and the remaining votes are resolved.

## 8. Victory checks

The game checks victory after every event that changes who is alive:

- Night resolution.
- Suicide Bomber detonation.
- Discussion vote resolution.

The formal outcomes are:

- **Town wins** when no Mafia members remain alive.
- **Mafia wins** when living Mafia members equal or outnumber all living non-Mafia players.

Witch and Suicide Bomber count as non-Mafia players for this calculation. Their informal personal allegiance does not alter the calculation.

If neither condition is met, the game continues.

## 9. Narration and device behaviour

The narrator is the automated God. The first version is designed for players in the same physical location.

- Public narration plays only on the host's device.
- Other devices receive synchronized visual state updates but do not play public narration.
- The God announces sleep, role wake-ups, go-to-sleep instructions, morning, discussion start and the discussion warning.
- All night roles are called every night in the fixed order, even if absent or eliminated.
- An absent or inactive role uses a randomized 5–15 second transition delay.
- Private information is displayed only on the relevant player's device. It is never read aloud.
- Suicide Bomber announces the detonation themselves and thereby reveals their own role; the application updates all devices without speaking a detonation announcement.
- At the end of the game, all players' roles are revealed, including roles of players eliminated earlier. The Bomber's role may already have been revealed at detonation.

## 10. Operational details and remaining design work

### Host continuity

The host remains the host and keeps the **Proceed to next round** control even after being eliminated. Elimination does not transfer host privileges.

If the host disconnects:
1. The host has 30 seconds to reconnect to the same room.
2. If they reconnect within that window, they retain host privileges.
3. If they do not reconnect, host responsibilities transfer to the earliest-joined eligible connected player.
4. If nobody else is connected when the grace period expires, the room temporarily has no host. The first eligible player to reconnect takes over.
5. The former host cannot reclaim host privileges during that game, even if they reconnect after the handover.
6. The new host's device becomes the narration device and must have audio enabled.

A disconnected player can reconnect using their existing room session; they remain an absentee and are not automatically eliminated. If they miss an action deadline, that action is unused. The current room implementation expires a room after 12 hours without room activity once everyone has disconnected; this is an operational default and may change with deployment.

### Rematches and room lifecycle

A finished game can be replayed in the same room:
- Keep the room code.
- Start a fresh game with a new game identity and fresh role assignment.
- Reset player readiness.
- Reset game settings to defaults; the host configures roles, timers and optional rules again.
- Players may leave or join between games, subject to the room's player limit.
- Retain the host between games unless they leave the room; if they leave, transfer host to the earliest-joined connected player.

### Narration assets

The narration system will use phrases and/or recordings prepared in advance and converted to voice for playback during the game. Only the host device plays public narration. Exact phrase catalogue, recording format, voice, language and browser audio-permission handling remain product-design work.

### Remaining product details

- Exact narration wording, voice/language, recorded-audio format and browser audio-permission recovery.
- Whether the UI should visually discourage Detective self-investigation (the allowed result is Not Mafia).
- Visibility of town discussion ballots before the host closes the round. The initial interface keeps ballots private and shows each player only their own current vote.
- Exact room idle lifetime and cleanup policy for the deployed service.
- Whether to retain the no-quorum Mafia rule after playtesting.


Future character ideas, including Boss Mafia and its tie-breaking ability, are out of scope for the initial rules and should be added without changing the core role model.
