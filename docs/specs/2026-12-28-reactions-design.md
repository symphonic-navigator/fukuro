# Reactions that ask first

*2026-12-28. Counterspells, parries, shields and attacks of opportunity: what happens in the turn of others, and only if the player wants it. Marked **(call)**: a decision made while building; change it if you disagree.*

How to add or change one: `docs/cookbook/add-a-reaction.md`.

## The idea

The fight stops and says what is coming, whom it will hurt, what could be done about it, the chance, and the price. Two answers: do it, or let it happen. Whoever is asked too often sets it to "always" or "never", for everybody or for one hero.

## Decisions

- **One question for the whole party.** All offers of all heroes stand in one list. If one fails, the others are asked again. **(call)**
- **Never, ask, always** for each reaction, for everybody; a hero can differ. Some have a limit beside it, such as the level of the spell. New games ask. A readied attack does not: one has chosen it already.
- **"From now on" counts from the next question.** The open one is still answered by hand. **(call)**
- **Always takes the surest way first**, then the next. **(call)**
- **Asked only when it helps.** A shield that could not turn the blow is not offered.
- **What the party does not know, the window does not tell.** A spell nobody has recognised is "something", and only Dispel Magic helps.
- **A counterspell is readied** in the rulebook, and so it is here. A game makes it an immediate action with one line: `cost: immediate`. The demo game does.
- **Any enemy instead of a chosen one**: whoever readies a counterspell need not name whom they watch. **(call)**
- **Enemies react too**, by the worth of each offer times its chance.

## How it works

A reaction is content, `reaction.*`: the moment it answers, who may, what it costs, how it is set at the beginning. Features give it to their bearers with `reactions`, or everybody has it. Its handler has two halves. `offer` says what could be done, and only reads. `run` does it, once it is paid. Between them the rules ask: `packages/rules/src/reactions.ts`.

Settings lie in the state, `reactions` for everybody and in each creature for their own. A command that is open runs again under the settings it began with, so changing them never changes the past. Saves from before keep what was set for attacks of opportunity.

The window is `apps/studio/src/gui/Reacting.tsx`. What it says of the moment comes from `packages/rules/src/news.ts`. The page is a part that a game can replace: `apps/studio/src/parts/reactions.tsx`.

## Not built

- Interrupting your own turn to counter what an enemy does while you still move.
- Counterspells outside fights.
