# Choose what a die shows

Use this when you want to see what happens after a skill check, an attack or a save goes well or badly, without playing until the dice agree.

## Files

| File | What you do there |
|---|---|
| none | In the Studio you change the game that is running, never the files |
| your own test | Set `arranged` in the state of the rules |

## Steps

1. Open the scene in the Studio (`pnpm dev`) and press **Play**.
2. Press **Dice**, or `F4`. Pick a number from 1 to 20. The next d20 that one of the party rolls shows it. The button above says so until it is used up: "Dice: next 20".
3. In a conversation the window also shows every roll you can choose right now, with the sides of its die that work and those that do not. So you see which numbers are worth a try.
4. Give the answer with the check. The die falls on your number, and the story goes on from there.
5. Press **Back to before the last roll**. The same answers are there again, and everything that came of the roll is undone, also a fight. Pick another number and take the other path.
6. **For every roll** keeps the number until you press **As it falls**.
7. In a test, or in a tool of your own, put the same wish into the state of the rules:

   <!-- from: packages/rules/test/arranged.test.ts -->
   ```ts
   const arrange = (state: GameState, natural: number, keep = false): GameState => ({ ...state, arranged: { natural, side: 'heroes', keep } })
   ```

   `side` is whose rolls it is for. For the paths of a story, a playthrough is shorter: [find-out-why.md](find-out-why.md).

## Check

```sh
npx vitest run packages/rules/test/arranged.test.ts apps/studio/test/tale.test.ts   # all green
```

The line in the conversation, or in the log of a fight, names the number you picked.

## Pitfalls

- The first d20 of the party counts, whatever it is for. If a fight begins, that is the initiative. Choose again when it is your turn.
- Bonuses still count. A 1 on a skill check can be enough, and a 20 can be too little.
- A critical hit is confirmed with a second die. With "next 20" that one falls as it likes; with "For every roll" it shows 20 too.
- Damage and other dice are not changed, nor are the rolls of enemies and rolls that nobody hears of.
- Only the last roll can be taken back, and not from another scene. To come back to an earlier point, save the game there.
- Not while a die falls, somebody else acts, or a question is open. The window says so.
- The window is only in the Studio. No finished game carries it along.
