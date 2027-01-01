export interface GameGuideSection {
  title: string;
  intro?: string;
  paragraphs?: string[];
  bullets?: string[];
  steps?: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
  note?: string;
}

export interface GameGuide {
  title: string;
  category: string;
  players: string;
  devices: string;
  summary: string;
  objective: string;
  playPath: string;
  heroClass: string;
  sections: GameGuideSection[];
}

/**
 * Player-facing guides for every game listed on the home page.
 * Keep these rules aligned with docs/games/*.md and the implemented game flows.
 */
export const GAME_GUIDES: Record<string, GameGuide> = {
  "mr-white": {
    title: "Mr. White",
    category: "Social deduction",
    players: "3–30 players",
    devices: "One shared phone or one phone per player",
    summary: "Everyone gets a secret word or role. Give one-word clues, spot the impostors, and try not to reveal too much.",
    objective: "Civilians try to identify every impostor. Undercover players try to blend in until their side can take over. Mr. White has no word at all—but gets one chance to guess the Civilian word when eliminated.",
    playPath: "/mr-white",
    heroClass: "border-game-line bg-game text-ink game-panel",
    sections: [
      {
        title: "Set up the game",
        intro: "Choose Pass the phone for a shared device, or Online room to play on individual phones in the same physical group.",
        steps: [
          "Enter everyone's names and choose how many Undercover and Mr. White players to include.",
          "Choose a word difficulty: Easy, Medium or Hard. Select a category or use mixed categories.",
          "Make sure there is at least one impostor and that the combined number of Undercover and Mr. White players is smaller than the number of Civilians.",
          "Tap Start game. The app randomly assigns roles and chooses a related pair of secret words."
        ],
        note: "For example, with three players you could have two Civilians and one impostor. The impostor count must always be smaller than the Civilian count."
      },
      {
        title: "Meet the characters",
        intro: "There are three roles. Civilians and Undercover players see only their own word—not the name of their role. Mr. White is the only player explicitly told their role.",
        table: {
          headers: ["Character", "What they receive", "Goal"],
          rows: [
            ["Civilian", "The shared Civilian secret word.", "Identify and eliminate the impostors."],
            ["Undercover", "A different but related word.", "Blend in, avoid elimination and survive until the impostors can win."],
            ["Mr. White", "No word. The app tells them they are Mr. White.", "Bluff convincingly—or guess the Civilian word after being eliminated."]
          ]
        },
        note: "Nobody is shown the other players' roles or words. Keep your reveal private."
      },
      {
        title: "Reveal your word privately",
        steps: [
          "Pass the phone to the person named on the screen.",
          "They tap Reveal my word and memorize the word or role shown.",
          "They tap Hide & pass and hand the phone to the next person.",
          "Repeat until everyone has seen their information, then begin the first round."
        ],
        bullets: [
          "In Pass the phone mode, a reveal is one-time only. In Online room mode, your own word can be revealed again and hides automatically after a few seconds.",
          "Do not let anyone else see your screen or reveal."
        ]
      },
      {
        title: "Give clues and discuss",
        steps: [
          "The app randomly chooses a speaking order for the round. Mr. White never speaks first.",
          "When your name appears, say exactly one word aloud as a clue. Do not say your secret word itself.",
          "If you are Mr. White, listen to earlier clues and improvise a clue that fits.",
          "After everyone still in the game has spoken, start the discussion.",
          "Discuss the clues and eliminate a player when the group agrees. You may eliminate more players during discussion or start the next round with a fresh speaking order."
        ],
        bullets: [
          "There is no timer for speaking or discussion.",
          "Eliminated players do not speak or vote in later rounds.",
          "Eliminated players' roles stay hidden until the game ends, except when the eliminated player is Mr. White."
        ]
      },
      {
        title: "Playing in an online room",
        steps: [
          "Have the host create a room and share the invite link or room code. Everyone joins with their own name.",
          "The host configures roles and words, then starts. Privately reveal your word and mark yourself ready.",
          "Give clues aloud. The current speaker or host advances; the host can skip a turn without eliminating anyone.",
          "The host can record a physical vote or start a secret digital vote. Each living player votes once for another living player. The most votes eliminates that player; a tie eliminates nobody.",
          "The group judges an eliminated Mr. White's spoken guess, and the host records the decision. At game over, the host can replay with the same room."
        ],
        note: "Reconnect using the same invite link on the same device. A stalled digital vote can be canceled by the host."
      },
      {
        title: "Mr. White's last chance",
        paragraphs: [
          "Whenever a Mr. White is eliminated, the app reveals that role and gives that player one chance to say the Civilians' secret word aloud. The group decides whether the guess is correct and records the result."
        ],
        bullets: [
          "A correct guess wins the game immediately for Mr. White.",
          "An incorrect guess leaves Mr. White eliminated; the normal winning conditions continue."
        ]
      },
      {
        title: "How to win",
        table: {
          headers: ["Side", "Winning condition"],
          rows: [
            ["Civilians", "All Undercover and Mr. White players are eliminated without a successful Mr. White guess."],
            ["Impostors", "The remaining Undercover and Mr. White players together equal or outnumber the remaining Civilians."],
            ["Mr. White", "Any eliminated Mr. White correctly guesses the Civilian word."]
          ]
        },
        paragraphs: [
          "At the end, everyone can see all roles and secret words. The group can also choose End game to stop early; an early-ended game has no winner."
        ]
      }
    ]
  },

  fishbowl: {
    title: "Fishbowl",
    category: "Team party game",
    players: "4–30 players",
    devices: "One phone per player",
    summary: "Write secret cards, split into two teams, then describe, hint and act out the same bowl of cards across three clue modes.",
    objective: "Score more points than the opposing team by getting your teammates to guess as many secret cards as possible.",
    playPath: "/fishbowl",
    heroClass: "border-game-line bg-game text-ink game-panel",
    sections: [
      {
        title: "Create a room and choose settings",
        intro: "One player creates a room and shares the invite link or room code. Everyone joins on their own phone, and the host plays too.",
        bullets: [
          "Cards per player: 3–10 (default: 3).",
          "Turn duration: 30, 60, 90 or 120 seconds (default: 60 seconds).",
          "Modes: Description, Password and Charades. All are enabled by default; the host may choose any combination.",
          "The host can remove players from the lobby before the game starts."
        ],
        note: "Once the game starts, new players cannot join, but existing players can reconnect."
      },
      {
        title: "Fill the fishbowl",
        steps: [
          "Each player privately writes exactly the configured number of cards.",
          "Use words, phrases, movie titles, celebrities, objects or inside jokes that your friends have a fair chance of guessing.",
          "Tap Submit cards. Submitted cards are private and cannot be edited.",
          "When everyone has submitted, the app shuffles all cards into one shared bowl."
        ]
      },
      {
        title: "Make two teams",
        paragraphs: [
          "The app randomly divides everyone into Team Blue and Team Green. If the player count is odd, one team has one extra player."
        ],
        bullets: [
          "The host can shuffle the teams again, swap players, or move a player from the larger team to the smaller team.",
          "When the group is happy with the teams, the host taps Start playing to lock them and begin."
        ]
      },
      {
        title: "Take turns giving clues",
        steps: [
          "The app selects a clue-giver from Team Blue first. Only the current clue-giver can see the active card and control the turn.",
          "Tap Ready · Start timer when you are ready.",
          "Give clues using the mode shown on screen. Your teammates guess aloud while the other team watches.",
          "Tap Correct +1 when your team guesses the card. Your team earns one point and that card leaves the bowl.",
          "Tap Pass when a card is too difficult. It returns to the bowl without a penalty.",
          "Continue until the timer runs out or the bowl is empty. An unfinished card returns to the bowl when time expires."
        ],
        note: "After a turn, the app switches to the other team and rotates the clue-giver through the teammates."
      },
      {
        title: "The three clue modes",
        table: {
          headers: ["Mode", "How to give a clue"],
          rows: [
            ["Description", "Describe the card in your own words without saying the words printed on it."],
            ["Password", "Give a single-word clue."],
            ["Charades", "Act out the card without speaking."]
          ]
        },
        paragraphs: [
          "For a card such as Penguin, you could describe it as a black-and-white bird that cannot fly, say Antarctica as your one-word Password clue, or waddle in Charades."
        ]
      },
      {
        title: "How the modes rotate",
        steps: [
          "Blue — Description",
          "Green — Description",
          "Blue — Password",
          "Green — Password",
          "Blue — Charades",
          "Green — Charades"
        ],
        paragraphs: [
          "The sequence repeats, rotating clue-givers, until the bowl is empty. If a mode is disabled in the settings, that mode is skipped."
        ],
        note: "There is one shared deck for the whole game. Correctly guessed cards leave the bowl and do not return for a later mode."
      },
      {
        title: "Scoring and winning",
        bullets: [
          "Every correctly guessed card is worth one point for the active team.",
          "The live scoreboard tracks Team Blue and Team Green.",
          "When the final card is guessed, the team with the higher score wins. Equal scores mean a draw.",
          "The host may end the game early; the current scores determine the winner."
        ]
      }
    ]
  },

  "who-am-i": {
    title: "Who Am I?",
    category: "Guessing game",
    players: "2–30 players",
    devices: "One phone per player",
    summary: "Everyone can see your secret identity except you. Ask yes-or-no questions, use the clues you learn, and try to guess yourself.",
    objective: "Be the first to correctly identify your own secret word. Successful guessers earn ranks while the remaining players keep trying.",
    playPath: "/who-am-i",
    heroClass: "border-game-line bg-game text-ink game-panel",
    sections: [
      {
        title: "Create a room and configure the game",
        intro: "One player creates a room and shares the invite link or room code. Everyone joins with their own name, including the host.",
        bullets: [
          "Difficulty: Easy, Medium or Hard (default: Medium).",
          "Suggestion time: 30, 60, 90 or 120 seconds (default: 60 seconds).",
          "Number of losers: how many players may remain without a correct guess when the game ends (default: 1).",
          "The host can remove players from the lobby before starting."
        ],
        paragraphs: [
          "When the host taps Start game, the app randomizes the turn order. New players cannot join after the game starts, but existing players can reconnect."
        ]
      },
      {
        title: "Get your secret word",
        intro: "Your first turn includes a category and suggestion stage. Later turns keep the same identity and go straight to guessing.",
        steps: [
          "On your first turn, choose a category such as Celebrities, Hollywood, Cricketers, Animals, Countries or Superheroes.",
          "Everyone else gets the configured suggestion time to privately submit up to five words or names that fit the category and difficulty. They may also skip.",
          "When everyone has submitted or time runs out, the app randomly selects an eligible suggestion. If nobody submits a usable word, it chooses from its own word bank.",
          "The app gives every player a different word for that game. Everyone else can see your assigned word; you see only a hidden word.",
          "On your later turns, skip category selection and suggestions and continue guessing the same identity."
        ],
        note: "Never show your screen to another player. Your own identity stays hidden from you until you guess correctly or the game ends."
      },
      {
        title: "Ask yes-or-no questions",
        table: {
          headers: ["What the group answers", "What you do next"],
          rows: [
            ["Yes", "Keep asking questions. There is no limit to how many questions you can ask while the answers are Yes."],
            ["No", "Your turn ends. Tap No · Next turn and the next player takes over."],
            ["You guessed correctly", "Tap Guessed ✓ and confirm with the group. You earn the next available rank and stop taking guessing turns."]
          ]
        },
        paragraphs: [
          "Ask questions aloud and listen to honest answers. For example, if your category is Cricketers and your secret identity is Virat Kohli, you might ask: Am I Indian? (Yes), Am I a batter? (Yes), then Am I a wicketkeeper? (No). You continue on a later turn with what you have learned."
        ],
        bullets: [
          "There is no guessing timer. Only the initial suggestion stage is timed.",
          "Only the current guesser or the host can record a turn outcome.",
          "Correct guessers stop taking turns but can still answer questions and suggest words for other players."
        ]
      },
      {
        title: "Ranks and winning",
        bullets: [
          "The first person to guess correctly earns 1st place; the next successful guesser earns 2nd place, then 3rd place, and so on.",
          "The game ends automatically when only the configured number of unranked players remain. Those players lose.",
          "For example, in a six-player game with two losers, the first four correct guessers earn ranks and the final two players lose.",
          "The player table shows rankings and assigned words. Your own word remains hidden until you guess it or the game ends."
        ],
        paragraphs: [
          "The host may end the game early. Results show the ranks earned so far and mark anyone who has not guessed as unsolved. If nobody has guessed, there is no winner."
        ]
      },
      {
        title: "Skipping and playing again",
        bullets: [
          "If someone disconnects, they can reconnect using the same invite link and device.",
          "The host can skip another player's stalled turn with confirmation; that player is not eliminated and gets another chance later.",
          "At the end, the host can tap Play again to keep the same room, players and settings while starting a new turn order and fresh secret words whenever possible."
        ]
      }
    ]
  },

  mafia: {
    title: "Mafia",
    category: "Social deduction",
    players: "5–30 players",
    devices: "One phone per player; each device controls announcements",
    summary: "Secret teams, night-time abilities and daytime voting. Work out who belongs to the Mafia before they gain control.",
    objective: "Town wins by eliminating every Mafia member. Mafia wins when the living Mafia members equal or outnumber all living non-Mafia players.",
    playPath: "/mafia",
    heroClass: "border-game-line bg-game text-ink game-panel",
    sections: [
      {
        title: "How a game is hosted",
        intro: "The app takes the place of a human moderator. The room host is still an ordinary player: creating the room does not reveal secret roles or give the host access to private actions.",
        bullets: [
          "Everyone plays on their own phone and may be together in person or connected remotely. Announcements play locally on each device when enabled.",
          "At game start, the host's device has announcements enabled by default; every other player starts muted. Each player can change their own sound preference during the game.",
          "Enabling sound does not replay old announcements. Time-critical night calls interrupt lower-priority speech on that device.",
          "In the same physical room, use judgment about how many devices have sound enabled to avoid duplicate audio and echo.",
          "Private information—including the Detective's investigation result—is shown only on the relevant player's device and is never spoken aloud."
        ]
      },
      {
        title: "Set up the roles",
        paragraphs: [
          "There are 5–30 players. Every game includes one Doctor, one Detective, at least one Mafia member and at least one Villager. The host chooses the Mafia count and whether to include the optional Witch and Suicide Bomber. Everyone else becomes a Villager."
        ],
        bullets: [
          "Witch: optional, at most one, and available only with 7 or more players.",
          "Suicide Bomber: optional, at most one, and available only with 8 or more players.",
          "The Mafia count must leave at least one Villager after the other roles are assigned.",
          "All connected players must mark themselves ready. Changing a setting clears everyone's ready status."
        ],
        table: {
          headers: ["Setting", "Allowed range", "Default"],
          rows: [
            ["Night action duration", "10–45 seconds", "30 seconds"],
            ["Discussion warning", "1–5 minutes", "2 minutes"],
            ["Consecutive-night target restriction", "On or off", "Off"]
          ]
        },
        note: "The group agrees the settings offline; the host enters those choices. There is no voting timer."
      },
      {
        title: "Meet the characters",
        table: {
          headers: ["Character", "Team / alignment", "Ability and purpose"],
          rows: [
            ["Mafia", "Mafia", "Privately discuss, vote and finalize one player to eliminate each night."],
            ["Villager", "Town", "No night ability. Use discussion and voting to identify Mafia."],
            ["Detective", "Town", "Investigate one living player each night and receive a private Mafia / Not Mafia result, or private nullification feedback."],
            ["Doctor", "Town", "Choose one living player to protect from the Mafia kill. The Doctor may protect themselves."],
            ["Witch", "Independent", "Optional. Spell one other living player each night to nullify that character's night ability for that night."],
            ["Suicide Bomber", "Independent", "Optional. Once during discussion, eliminate themselves and one other living player; they reveal their own role when announcing it."]
          ]
        },
        paragraphs: [
          "Witch and Suicide Bomber are independent characters, not Mafia. For the Town-versus-Mafia victory count, however, every living non-Mafia character—including both independent characters—counts on the non-Mafia side."
        ]
      },
      {
        title: "Night: secret actions",
        intro: "Each night follows the same order. Witch is included only when the game roster contains a Witch; Mafia, Detective and Doctor are always included.",
        steps: [
          "Witch wakes first, if included, and chooses one other living player to spell.",
          "Mafia wakes, privately discusses and votes for a target. The team sees a private tally.",
          "Detective wakes and chooses one living player to investigate. The result appears immediately and privately on the Detective's phone.",
          "Doctor wakes and chooses one living player to protect."
        ],
        bullets: [
          "Every night starts with a 3-second eyes-closed buffer, then each configured role gets a fixed 3-second wake-up announcement window.",
          "The role action timer starts when that server-controlled window ends, whether or not any device has finished speaking. Audio never controls game progression.",
          "After a successful Witch, Detective or Doctor action, the character is told to go to sleep during the existing 3-second confirmation interval. The same sleep/transition interval follows an action timeout.",
          "Mafia uses the full action window to discuss, vote and manually finalize the kill. After Finalize Kill—or a timeout—the Mafia sleep call plays during the 3-second transition.",
          "A configured role is still called even if all of its holders have been eliminated. After its 3-second wake-up window, the sleep call plays during the existing random 5–15 second inactive-role delay.",
          "A role that was never included is skipped completely—there is no wake-up call or inactive-role delay.",
          "Suicide Bomber does not take part in the night sequence."
        ]
      },
      {
        title: "Mafia voting and finalizing the kill",
        bullets: [
          "Each living Mafia member votes privately on their own phone and may change their vote until someone finalizes.",
          "Finalize Kill becomes available when one target has a unique highest vote count. An absolute majority is not required.",
          "Any living Mafia member may finalize. The first valid press locks the team's target.",
          "There is no minimum quorum: even one submitted vote can create a unique leader.",
          "A tie or no votes means there is no unique leader. A unique leader is not selected automatically—the team must press Finalize Kill before the deadline or no kill occurs."
        ]
      },
      {
        title: "How Witch's spell works",
        intro: "The spell lasts for one night and affects the target character's own night ability—not other abilities used on that character.",
        table: {
          headers: ["Witch targets", "Effect"],
          rows: [
            ["Any Mafia member", "The entire Mafia team's kill ability is nullified for that night."],
            ["Detective", "The Detective receives private nullification feedback instead of an investigation result."],
            ["Doctor", "The Doctor's protection is nullified. The Doctor is not told."],
            ["Villager or Suicide Bomber", "No effect."],
            ["Witch", "The Witch cannot target herself."]
          ]
        },
        note: "For example, spelling a Villager does not stop the Doctor from protecting that Villager. The Witch must target the Doctor to nullify the Doctor's protection."
      },
      {
        title: "Morning: discussion and voting",
        steps: [
          "After the Doctor's turn, the app resolves the night and announces morning. The public announcement does not reveal private roles or the Detective's result.",
          "Living players discuss what happened and vote on a player they suspect is Mafia. Discussion and voting happen at the same time.",
          "The discussion timer is only a warning. When it expires, devices with announcements enabled say that discussion time is over; voting remains open.",
          "The host chooses Proceed to next round to close discussion and resolve votes. The host remains a player and does not see secret roles."
        ],
        bullets: [
          "There is no voting deadline. Players may change their vote, abstain or self-vote until the host proceeds.",
          "A player is eliminated only with strictly more than half of all living players at resolution—not merely more than half of votes cast.",
          "If the threshold is not reached, nobody is eliminated. The game checks victory and starts another night if it continues.",
          "Eliminated players' roles remain hidden until the game ends, except that the Suicide Bomber reveals their own role when detonating."
        ],
        note: "Example: with six players alive, at least four votes are required to eliminate someone."
      },
      {
        title: "Suicide Bomber during discussion",
        steps: [
          "The living Suicide Bomber may choose any other living player and confirm the detonation once per game.",
          "The Bomber announces aloud that they are taking someone with them, revealing their own role.",
          "The app immediately eliminates the Bomber and the chosen player. The target's role remains secret."
        ],
        bullets: [
          "Votes submitted by the Bomber and their target are removed. Other living players' votes are retained.",
          "The app checks victory immediately. If the game continues, discussion resumes and the host still decides when to proceed."
        ]
      },
      {
        title: "How to win",
        table: {
          headers: ["Side", "Winning condition"],
          rows: [
            ["Town", "Every Mafia member has been eliminated."],
            ["Mafia", "Living Mafia members equal or outnumber all living non-Mafia players."]
          ]
        },
        paragraphs: [
          "Victory is checked after night resolution, a Suicide Bomber detonation and discussion vote resolution. If neither side has won, the next round begins."
        ]
      }
    ]
  }
};
