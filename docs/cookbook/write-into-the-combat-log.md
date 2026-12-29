# Write into the combat log

Use this when a bonus, a rule or a deed of your game should show up in the combat log in words the player understands. The log is where players find out why something happened, so nothing may be missing there. For another look of the log: [replace-a-piece-of-the-screen.md](replace-a-piece-of-the-screen.md), piece `log`.

This is there by itself:

- Every attack, save, check and damage has a line with its die, its total and what it had to reach. Unfolded, it shows each bonus with its name and type. What did not count, because a better bonus of its type was there, is crossed out.
- What the moment gave stands on the line itself, without unfolding: flanking, cover, higher ground.
- Damage, healing, poison doses and durations unfold into their dice and bonuses. A roll of your own does so if it says what it is for: [show-a-roll.md](show-a-roll.md), step 5.
- Rolls in conversations and on the road are in it like those of a fight.

- What the player was told on the screen, such as a new quest or something found, is kept as well. Why something does not work is only shown.

A bonus of yours needs nothing for this. Its label is the name of the feature or item it comes from.

## Files

| File | What you do there |
|---|---|
| `content/<name>.yaml` | A good `name`: it is what the log calls the bonus |
| `scripts/<name>.ts` | `ctx.note('…')` for what no number tells |

## Steps

1. Read your name as a line of a bill: "Oiled Joints +2" says something, "Buff 3" does not.
2. A script that does something without a roll says so. The line begins with who it is and what the feature is called: `ctx.note('drinks the storm')` becomes "Ada: Storm Glove drinks the storm."
3. In the engine, for a new kind of event in `packages/rules/src/events.ts`: add a `case` to `describe` in `packages/crpg/src/log.ts`. TypeScript asks for it. Use `rolled(…)` if a die was thrown, and hand over `details` with `parts`, `die` and `total`.
4. In the engine, for something the moment gives: add its part with `source: 'situation/<name>'`, as `packages/rules/src/combat.ts` does for flanking. It then stands on the line itself.
5. In the engine, for something the player shall see at once and find again later: `session.announce(kind, title, text)`. For a refusal, which nobody looks up later: `session.messages.add('bad', '', text)`.

## Check

```sh
pnpm check   # in the folder of the game
pnpm dev     # fight, press L, "Rolls", "Unfold all"
```

In the engine: `npx vitest run packages/crpg/test/log.test.ts apps/studio/test/screen.test.ts`.

## Pitfalls

- The die and the parts that count have to come to the total. If they don't, a part is missing: find it, don't hide it.
- `text` is the whole sentence with its numbers, for screen readers and `pnpm sim`. `short` is the same without them.
- The log keeps the last lines only, and it is no memory: a script that wants to know what happened asks the story or the state.
