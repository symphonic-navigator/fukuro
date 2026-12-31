# Add a monster

Use this for any creature that fights: beasts, the dead, devils, archons, elementals. For the one at the end of the dungeon go on with [build-a-boss.md](build-a-boss.md).

## Files

| File | What to do there |
|---|---|
| `packages/rules-data/content/creatures/<name>.yaml` | The creature. In a game of its own: `content/creatures` there |
| `packages/rules-data/content/monster-abilities/<name>.yaml` | What only it can do, if no existing ability fits |
| `packages/rules-data/test/bestiary.test.ts` | Its numbers from the rulebook |

## Steps

1. Look for something similar: `ls packages/rules-data/content/creatures`. `pnpm new creature "Marsh Toad"` writes an animal to start from.
2. Fill it in. Numbers that follow from others are left out. `type` is a word of the rulebook, such as `animal`, `construct`, `dragon`, `humanoid`, `magical beast`, `outsider`, `undead` or `vermin`. If there is a `kind` of that name, it thinks like that unless you say otherwise:

   ```yaml
   id: creature.marsh-toad
   name: Marsh Toad
   text: As big as a sheep, and it has never been kissed.
   cr: 1
   type: animal
   alignment: N
   size: medium
   speed: 30
   scores: { str: 13, dex: 12, con: 14, int: 2, wis: 10, cha: 6 }
   hitDice: 2
   hitDie: 8
   bab: 1
   saves: { fort: 3, ref: 3, will: 0 }            # before Constitution, Dexterity and Wisdom
   naturalArmor: 2
   attacks: [{ name: Bite, damage: 1d6, types: [piercing, bludgeoning] }]
   features: [feature.natural-weapons, feature.four-legs, feature.sour-blood]
   skills: { perception: 4 }                      # before the ability, and before the size bonus on stealth
   ```

   The rulebook prints totals. Take the ability modifier off saves and skills. Attack, damage, armor class and hit points come by themselves.
3. Take abilities that exist before you write one. Useful ones: `darkvision`, `four-legs`, `flight`, `improved-initiative`, `weapon-finesse`, `fire-body`, `fast-healing-2`, `spell-resistance-15`, `reduction-5-good-silver`, `devil-traits`, `demon-traits`, `archon-traits`, `elemental-traits`, and `celestial` or `fiendish` for a beast from above or below.
4. Write what is missing as a `monster-ability`. These handlers are made for creatures:

   | Handler | For |
   |---|---|
   | `recharge` | A breath that comes back after 1d4 rounds |
   | `daunt` | Auras of fear, menace or stench: one save for each enemy |
   | `apply-on-hit` | Poison, burning and wounds from its attacks |
   | `apply-to-attacker` | Whoever hurts it gets something back |
   | `hold-weapon` | Weapons that hit it stick to it |
   | `squeeze` | Crushes whoever it holds |
   | `call-in` | Marks first, pain later |
   | `suffer` | Damage each round, such as fire |

   ```yaml
   id: feature.sour-blood
   name: Sour Blood
   text: Whoever wounds the toad needs a Fortitude save, or feels sick for a round.
   kind: monster-ability
   on:
     damage.dealt: { as: target, handler: apply-to-attacker, params: { feature: feature.nauseated, duration: { rounds: 1 }, max: 1, save: { type: fort, dc: "10 + floor(level / 2) + mod.con" } } }
   ```

   All of them with their parameters: [the reference](../authoring/reference.md). Something it does on its turn is an action, like `actions/fire-breath`.
5. Give it a figure with `look`. `figure.humanoid` also has `wings`, `horns`, `tail`, `muzzle` and `halo`; `figure.beast` has `kind` (`dog`, `wolf`, `rat`, `cat`, `badger`, `weasel`, `horse`, `beetle`), `eyes` and `flames`; `figure.bird`, `figure.snake` and `figure.toad` take `size`, `fur` and `belly`; `figure.elemental` has `kind`; `figure.mimic` is a chest with teeth; `figure.light` floats:

   ```yaml
   look: { asset: figure.beast, kind: wolf, size: 0.6, fur: "#2a1512", belly: "#5a2016", eyes: "#ff7a2a", flames: "#ff6a1a" }
   ```

   Without it, it looks like the one it is `under`, or gets a plain figure for its type. More: [say-what-things-look-like.md](say-what-things-look-like.md).
6. Say how well known it is, if it is not as usual: `fame: common` for what everybody has seen, `fame: rare` for what hardly anybody has. An older or bigger version of a creature that exists begins with `under:`. More: [let-heroes-know-their-enemies.md](let-heroes-know-their-enemies.md).
7. Is it so big that its body stays in the way once it is down, such as a dragon in a tunnel? Everybody else can be walked over when dying or dead, in a fight and outside. Write a `monster-ability` with the rule `body-blocks`, and make sure there is a way around it:

   ```yaml
   id: feature.mountain-of-flesh
   name: Mountain of Flesh
   text: Even dead it fills the tunnel.
   kind: monster-ability
   rules: [{ rule: body-blocks, set: true }]
   ```

8. Does it attack some creatures in another way? Write that attack below the usual one and say `against` whom it is: a type, a subtype such as `orc`, or `good` and `evil`. Against those it takes the place of the attack above it, everywhere: in full attacks, in attacks of opportunity, in the hint before the blow. It is no attack more, and nobody has to choose it. `look: { clip: … }` gives it a movement of its own, if the model has one: [add-a-creature-model.md](add-a-creature-model.md).

   ```yaml
   attacks:
     - { name: Bite, damage: 1d6, types: [piercing, bludgeoning] }
     - { name: Sticky Tongue, damage: "0", types: [bludgeoning], against: [humanoid], features: [feature.sticky-tongue], look: { clip: lick } }
   ```

   What the second attack brings listens with `when: { using: this-item }`, and so only when it is the one that hits.
9. Test it against the printed stat block: hit points, armor class, saves, attack. Then one test for each ability, with fixed dice.
10. Where is it at home, and how many go about together? `roams: [swamp]` and `band: [1, 4]`. Then it can come at night where the country has that tag: [say-how-dangerous-a-place-is.md](say-how-dangerous-a-place-is.md).
11. Measure it. The challenge rating is a hint, the AI and your party decide.

## Check

```sh
pnpm validate                                                   # all fine
npx vitest run packages/rules-data/test/bestiary.test.ts        # all green
pnpm sim --heroes fighter:1,cleric:1 --monsters marsh-toad      # one fight, blow by blow
pnpm balance marsh-toad                                         # how many of them a party of four can take
pnpm dev                                                        # /gallery.html?monsters=toad shows its figure
```

## Pitfalls

- Whoever gets up again while somebody stands on their square is moved to the nearest free one.
- With `body-blocks`, a corridor is shut for good once it falls there. A story that needs the way behind it is stuck.
- Without `feature.natural-weapons` it counts as unarmed and gives away attacks of opportunity.
- The first attack of a creature cannot have `against`: there is none whose place it could take. If several fit, the first of them counts.
- `secondary: true` belongs to attacks that go along with others. Leave it away for the only attack.
- A resource is there again in the next fight only with `per: combat`; with `per: rest` it waits for the night.
- Creatures cannot leave the ground in a fight, although the scene can have floors above each other. Those that fly have their flying speed as `speed`, and `feature.flight`.
- Small creatures with damage reduction and fast healing make long fights, because low heroes hardly get through. `pnpm balance` shows only who wins, so read one fight with `pnpm sim` too.
- Only open game content, and nothing from other games.
