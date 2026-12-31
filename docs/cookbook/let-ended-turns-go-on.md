# Let ended turns go on

Use this when players shall be able to go back to a turn they have ended too early. It works among heroes who act one after another: as long as nobody else has acted since, a turn that was ended can be taken up again, with what was left of it. By the rulebook an ended turn is over, so a game has to switch it on.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `ended-turns: can-go-on`. Without it: `final` |
| `packages/rules/src/combat.ts` | `endTurn`, `endForGood`, `together`, `switchTurn`: how it works |
| `packages/rules/src/state.ts` | In the encounter: `goOn` is the switch, `ended` names those who can go back |

## Steps

1. Switch it on:

   ```yaml
   # game.yaml
   settings:
     ended-turns: can-go-on
   ```

2. Nothing else is needed. Whoever has ended their turn gets a check mark at the portrait. A click there, Tab, or LT and RT on a controller lead back.
3. A part of your own that shows the party or the order of turns finds it in `ended` of each face.
4. A script or a mind that leads heroes goes back with the command `switch`, the same that changes between heroes in the middle of a turn. `together` names everybody it can go to: first whoever acts, last those who have ended their turn.

5. What happens when:

| | |
|---|---|
| Order A, B, C, then an enemy | After A and B have ended, C can hand over to either of them. When C ends too, all three are over |
| What is left | Exactly what was left. Nothing is filled up, and nothing runs out: a turn begins once |
| What comes at the end of a turn (`turn.ended`, such as another save) | Once, when nobody can go back any more, in the order in which the turns were ended |
| A full attack with blows left | Goes on. What follows from its hits (`attacks.finished`) waits for its end |
| An enemy, somebody steered by the computer, or a new round | Closes all of them |
| Whoever falls or cannot act | Cannot go back |
| Enemies among themselves | Their turns are over at once |

## Check

```sh
npx vitest run packages/rules/test/fight.test.ts apps/studio/test/screen.test.ts
pnpm hands "ended too early"
```

## Pitfalls

- A handler on `turn.ended` may run after friends have acted. Do not count on nothing having happened since the last deed of its bearer.
- Whoever asks "who acts together?" also gets those who have ended their turn. If you want to end turns for somebody, leave out `encounter.ended`.
- End a turn by `endTurn`, never by hand: it alone knows whether the end is final.
