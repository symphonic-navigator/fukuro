# Build a room with a new kind of enemy

Use this for the whole way from an empty file to a fight that is worth playing, with nothing but text. Each step has a recipe of its own; this one puts them in order.

## Files

| File | What you do there |
|---|---|
| `content/creatures/<name>.yaml` of your game | The enemy. In the engine: `packages/rules-data/content/creatures` |
| `content/kinds/<name>.yaml` | How its people think, if no kind fits |
| `scenes/<scene>.yaml` | The room |

## Steps

1. Write the enemy: [add-a-monster.md](add-a-monster.md). A kind, if its people think in a way of their own: [say-how-enemies-think.md](say-how-enemies-think.md).

   ```yaml
   id: kind.lamp-eater
   name: Lamp-Eater
   text: Loves the dark, and never fights fair if it can help it.
   under: kind.humanoid
   values: { caution: 0.8, tactics: 0.8, courage: 0.4, hunts: weakest }
   ```

   ```yaml
   id: creature.lamp-eater
   name: Lamp-Eater
   text: A thin grey thing with wide eyes. It puts out candles with two fingers.
   cr: 0.5
   type: humanoid
   kind: kind.lamp-eater
   alignment: NE
   size: small
   speed: 30
   scores: { str: 9, dex: 16, con: 12, int: 10, wis: 11, cha: 7 }
   hitDice: 2
   hitDie: 8
   bab: 1
   saves: { fort: 0, ref: 3, will: 0 }
   attacks: [{ name: Claw, count: 2, damage: 1d3, types: [slashing] }]
   features: [feature.natural-weapons, feature.darkvision]
   skills: { stealth: 8, perception: 4 }
   ```

2. Write the room. Squares are 5 feet, whole numbers for creatures mean the middle of a square, heights are feet.

   ```yaml
   name: The dark pantry
   size: [16, 12]
   floor: floor.flagstones
   mood: cellar
   walls:
     - { asset: wall.stone, from: [0, 0.5], to: [16, 0.5] }
   props:
     - { asset: light.brazier, at: [4, 6] }
     - { asset: prop.pillar, at: [9, 5] }
   objects:
     - { kind: barrel, key: oil, name: Barrel of lamp oil, at: [11, 7], breaks: { hp: 5, weak: [fire], action: action.barrel-of-fire-oil } }
   places:
     - { key: behind-the-pillar, means: [hide], at: [10.5, 5.5] }
     - { key: back-door, means: [escape], at: [15.5, 6.5], shown: never }
   creatures:
     - { key: brana, hero: fighter 1, at: [2, 6] }
     - { key: eater-1, monster: creature.lamp-eater, at: [11, 5] }
     - { key: eater-2, monster: creature.lamp-eater, at: [12, 8] }
   patrols:
     - { key: round, who: [eater-2], points: [{ at: [12, 8], wait: 6, do: look-around }, { at: [6, 9], wait: 4 }] }
   ```

3. Give the room more to do: [upper floors](build-on-several-floors.md), [places](add-a-place.md), [things to use](add-something-to-use-in-a-fight.md), [waves, phases and goals](direct-a-fight.md), [patrols](add-a-patrol.md), [factions](add-a-faction.md).

4. Look at it from above, and ask what is wrong: [look-at-a-scene-from-above.md](look-at-a-scene-from-above.md).

5. Let it be fought fifty times, and once with reasons. A fight that is worth its while lasts 4 to 8 rounds. The heroes of the simulator win nearly always if the fight is meant for their level; a hard one costs somebody their feet in every third fight. If nobody ever goes down, add one more enemy before you make the others stronger.

   Names of floors, props and moods: put in a wrong one, and `pnpm game . check` lists those that exist.

## Check

```sh
pnpm validate                                          # all fine
pnpm game . check --json                               # [] or hints you agree with
pnpm map dark-pantry --overlay light                   # is it dark where they wait?
pnpm sim --scene dark-pantry --runs 50 --compare easy,normal,hard
pnpm sim --scene dark-pantry --seed 1 --why            # why does it do that?
```

In a game of its own the commands are the same. Its packages have to be there: `node setup.ts`, once.

## Pitfalls

- Enemies who flee need a way out: the edge of the scene, or a place that means `escape`. The check says who has none.
- "Never ends" in the simulator means that nobody gets to anybody: a locked door, or a ledge without a ladder.
- Creatures with a bow in the bag take it out if they like to keep away (`trait.archer`). Without such a trait they walk up.
