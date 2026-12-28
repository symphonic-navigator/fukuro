# Play from the middle of a story

Use this when you want to try what happens late in a story without playing up to it, or to see why something has not happened yet while you play.

## Files

| File | What you do there |
|---|---|
| none | You change the game that is running, never the files |

## Steps

1. Open the scene in the Studio (`pnpm dev`) and press **Play**.
2. Press **Story**, or `F2`. The window has four pages:

   | Page | What you see | What you can do |
   |---|---|---|
   | Quests | The stage, its objectives, and for every open one the condition it waits for, with ✓ and ✗ | Begin, tick off an objective, end it with any outcome |
   | States | Every state with its value, those of characters once per hero | Set it. Derived states say what they are worked out from |
   | People | Who is here, and what became of them | Make them hostile, or change their fate |
   | Items | What the party has | One more, one less |

3. Search by name, ID or summary. "Only what has changed" leaves the states that are not at their start value.
4. A click on a name opens the file that defines it.
5. Go ahead stage by stage: tick off the objectives. Then the quest takes the same way as in the game.
6. Save the game under **Scenes and saved games** (the button with the name of the scene) to come back to this point again.
7. **Restart** plays once more from where you pressed Play, with new dice, also when the party is in another scene by now. Nothing of the running game is kept.

## Check

The journal (`J`) says what the player would read at this point. For something that should stay true, write a playthrough instead: [find-out-why.md](find-out-why.md).

## Pitfalls

- A change counts like an effect of the story. Reactions fire, quests go on, a hostile guard attacks.
- "End it" skips the stages in between, with everything their dialogues would have set. A state that such a dialogue sets stays as it was.
- Not during a conversation, a fight or a sequence. The window says so and changes nothing.
- The window is only in the Studio. No finished game carries it along.
