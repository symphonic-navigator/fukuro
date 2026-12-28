# Preparations

*2026-12-28. The party casts its lasting spells on everybody with one press, by a plan made once. Marked **(call)**: a decision made while building; change it if you disagree.*

How to use and change it: `docs/cookbook/let-the-party-prepare.md`.

## The idea

Blessing six people by hand is twenty presses before every door, and always the same ones. Here it is one, and the plan shows what each spell does for whom before it is spent. Nothing gets cheaper: every spell uses its slot, takes its round and can fail.

## Decisions

- **Off until the game or its story gives it.** `settings: { preparations: { open: true } }`, or the effect `set-preparations`.
- **Three parts by how long a spell lasts:** for the day, before a fight, for the worst. The player can move each spell.
- **A suggestion from the start.** It casts only what adds something, on whom it helps most, and keeps half of the shared slots.
- **What is in vain is said.** Two bonuses of the same type do not add up; the page names the one that is as good.
- **The time is that of the rulebook.** Everybody casts at once, one spell a round. A game can switch it off.
- **Taking back** works until somebody takes a step. **(call)**
- **The part for the day is done by itself after a night**, unless the player switches it off. **(call)**
- **A quarter of its time left** is enough to leave a spell alone. **(call)**
- **Dice are not shown** while everybody casts. What went wrong is listed. **(call)**
- **LB and RB turn the pages** of the book here as everywhere. The left stick, pressed, goes to the next part. **(call)**

## How it works

`packages/crpg/src/preparing.ts` holds the rules and names no spell. A board is made of the state: every ability somebody has that is meant for friends, done once on a copy to see what it leaves. A plan is one line for each ability: on whom, by whom, when. From both follow the castings, what is missing and what is left. Doing it goes through `doDeed`, the same way as from the action bar.

The plan, the switch of the story and the morning are part of the save, `preparations`. Saves from before have none and get the suggestion.

The page is `apps/studio/src/parts/preparations.tsx`, the card `parts/ready.tsx`, both parts a game can replace. The sign on the road is `apps/studio/src/gui/Ready.tsx`.

## Not built

- Scrolls, wands and potions in the plan.
- Filling the slots of the next day with what the plan needs, on the page for spells.
- Several plans with names.
