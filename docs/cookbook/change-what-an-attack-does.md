# Change what an attack does with a switch

Use this when a hero should strike or shoot another way for as long as the player wants: every blow goes on to a second enemy, whoever shoots comes closer first, or a full attack has one more shot. The player switches it on once and then attacks as always. For a skill that is aimed by itself each time, write an action without a switch.

## Files

| File | What you do there |
|---|---|
| `content/stances/<name>.yaml` | The stance: `attacksAs`, the rule `comes-within`, or a handler at `attacks.assembling` with the rule `attacks-fully` |
| `content/actions/<name>.yaml` | The switch: `cost: free`, `target: { kind: self }` and `toggle` |
| `content/actions/<blow>.yaml` | Only for `attacksAs`: the blow itself |
| `content/feats/<name>.yaml` or any other feature | `actions: [action.<switch>]` gives the switch to whoever has the feature |

## Steps

1. Write the blow. It is an action like any other, with `range: weapon`. Give it no `glyph`: it never lies on the bar. Its `text` stands on the card of the attack, so say in one line what is more, and what it costs.

   <!-- from: packages/rules-data/content/actions/cleaving-blow.yaml -->
   ```yaml
   text: A hit goes on to another enemy beside the first. Costs 2 AC until the next turn.
   target: { kind: creature, who: enemies, range: weapon }
   handler: cleave
   ```

2. Write the stance. While it is on, a single attack with the main weapon is done as this action.

   <!-- from: packages/rules-data/content/stances/cleave-stance.yaml -->
   ```yaml
   kind: stance
   tags: [single-blow]
   attacksAs: action.cleaving-blow
   ```

   - Say in `refuses` and `lacks` of the handler against whom it does not do all it is for: [say-on-whom-a-skill-works.md](say-on-whom-a-skill-works.md). There it stays a plain attack, and costs nothing. Cleave has no price against somebody who stands alone.
   - It costs the standard action of the attack. Full attacks, charges and attacks of opportunity stay what they are, so the switch never takes a full attack away.
   - Two stances with the same tag push each other out. Give `single-blow` to everything that makes something of a single attack.

3. Write the switch, and name it in `actions` of the feat.

   <!-- from: packages/rules-data/content/actions/cleave.yaml -->
   ```yaml
   cost: free
   target: { kind: self }
   toggle: feature.cleave-stance
   ```

4. To let whoever shoots come closer first, set the rule `comes-within`, in feet. It is a wish of the player, and the rules move nobody by it.

   <!-- from: packages/rules-data/content/stances/point-blank-stance.yaml -->
   ```yaml
   rules: [{ rule: comes-within, set: 30, when: { tag: ranged } }]
   ```

   The bonus itself belongs to the feat and holds without the switch.

5. To change a full attack, let the stance answer the moment `attacks.assembling`. `extra-attack` adds a blow and lowers them all:

   <!-- from: packages/rules-data/content/stances/rapid-shot-stance.yaml -->
   ```yaml
   rules: [{ rule: attacks-fully, set: true, when: { tag: ranged } }]
   on:
     attacks.assembling: { handler: extra-attack, params: { penalty: -2, ranged: true } }
   ```

   - The rule `attacks-fully` saves the player a press: a plain attack begins the full attack, as long as the whole turn is there and it has more than one blow. After the first blow they may still walk away instead.
   - The engine brings one such switch itself: `action.two-weapons`, for whoever holds a weapon in each hand. Its stance sets the rule `both-hands`. A game changes both like any other content, or takes the action out at the moment `actions.listing`; then the bar has a button "Two weapons" instead.
   - With only one action, as in a surprise round, or after a walk, it stays one blow without the penalty. The card says so before the press.
   - Does your game want every attack to be a full one when it can be? Give the rule to the peoples or classes of the game, without any stance: [change-what-the-engine-brings.md](change-what-the-engine-brings.md).
   - Should it be a button in the bar and no switch? Give the feat the tag `full-attack-style` and the handler `style: true`.

6. Would your game rather have a button that is aimed each time? Give the blow to the feat, in `content` of your game:

   ```yaml
   change: feature.cleave
   actions: [action.cleaving-blow]
   ```

   Then the blow needs a `glyph` as well: `change: action.cleaving-blow`.

In code, `insteadOfAttack(w, actor, target)` says what an attack on somebody becomes, or null. The card, the minds of enemies and the rules all ask it.

## Check

```sh
pnpm validate
npx vitest run packages/rules-data/test/slice.test.ts packages/crpg/test/bars.test.ts apps/studio/test/commander.test.ts
pnpm dev     # open burning-hall, press Play
```

Switch it on and point at an enemy with another one beside them: the card says what the blow becomes. Point at one who stands alone: it says nothing of it.

## Pitfalls

- Without `lacks` the blow takes the place of every attack, also where it only costs something.
- Do not put the bonus of a feat behind its switch if the rulebook gives it all the time. The player would have to switch on what is theirs already.
- Enemies switch stances on by themselves if an attack gets better by it. They find `attacksAs` without your help.
