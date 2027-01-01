# Make steps, blows and magic heard

Use this when a place shall sound like its ground, when a creature shall walk on paws or a tail, when a weapon, an armor or a spell shall have a sound of its own, or when a figure steps out of time.

Nobody plays a sound here. A thing says what it is, the engine makes names of that, and the first name that somebody has recorded is played. So a new ground needs one word, and it is heard as soon as `step-<word>` exists: [add-a-sound.md](add-a-sound.md).

## Files

| File | What you say there |
|---|---|
| `look` of a creature, an item or a ground | `steps`, `sounds`, in the tables below |
| `code/assets/<place>/…` or `assets/base` | `surface` of a landscape, a floor, a deck or stairs |
| `sounds/sounds.yaml` | Which sound stands in for another one |
| `apps/studio/src/game/noises.ts` | How names are made, and how loud each gait is. Only the arithmetic, with a test beside it |

## Steps

1. The ground. A floor, a deck and stairs have one word. A landscape answers for every point:

   ```ts
   export const MARSH: LandAsset = {
     id: 'land.marsh', /* … */
     surface: (x, y) => (onJetty(x, y) ? 'boards' : height(x, y) < 0 ? 'water' : 'mud'),
   }
   ```

   Use these words where they fit: `stone`, `boards`, `earth`, `grass`, `leaves`, `gravel`, `sand`, `mud`, `water`, `ice` and `embers`; `straw` and `rug` borrow theirs. `none` is silent, such as a rope. Whoever says nothing sounds like earth. The recordings themselves are not in the repository: put yours into `sounds/`.
2. What lies on the ground wins over it while it lies there:

   ```yaml
   # content/grounds/honey.yaml
   look: { like: oil, color: "#c98a1a", steps: mud }
   ```

3. The feet. Boots need no word, and whoever is large treads heavily by itself:

   ```yaml
   # content/creatures/marsh-cat.yaml
   look: { asset: figure.beast, kind: wolf, steps: paws }
   ```

   | `steps` of a creature | For |
   |---|---|
   | `paws` | dogs, wolves, rats |
   | `skitter` | spiders, beetles |
   | `slither` | whatever has no feet and lies on the ground |
   | `heavy` | giants. From the size large on without a word |
   | `none` | whatever floats |

   The names are tried in this order: `step-stone-paws`, `step-paws`, `step-stone`, `step`.
4. Weapons and armor. Without a word a weapon sounds like the first kind of damage it does (`hit-slashing`), a natural attack like its name first (`hit-bite`), and armor like what its kind usually is made of: `leather` (light), `mail` (medium), `plate` (heavy), `wood` (shields).

   ```yaml
   # content/items/bell-hammer.yaml: hit-bell, then hit-bludgeoning
   look: { held: hammer, sounds: bell }
   # content/items/bronze-shield.yaml: block-metal
   look: { held: round, sounds: metal }
   ```

5. Own names in `sounds/sounds.yaml`, until somebody records them: `hit-bell: { takes: block-metal, pitch: 0.7 }`.

**Which names there are**

| What happens | Names, best one first |
|---|---|
| A foot comes down | `step-<ground>-<feet>`, `step-<feet>`, `step-<ground>`, `step`; with mail or plate also `gear-<armor>` |
| A weapon is swung | `swing-heavy` with two hands, `swing-light`, `swing` |
| Somebody charges, or throws themselves against another | `rush` |
| Something is shot | `shoot-<sounds>`, `shoot-crossbow` or `shoot-bow`, `shoot` |
| A blow lands | `hit-<sounds or name>`, `hit-<damage>`, `hit`; a critical one also `hit-critical` |
| A blow misses by a little | `block-<what it struck>`, `block`. First the shield, then the armor, then the `hide` |
| A blow misses by more | nothing but the swing |
| A spell is cast | `cast-<school>`, `cast` |
| It arrives | `magic-<damage, word of the spell, healing, school>`, `magic` |
| Ground appears whose look says `arrives` | `ground-<arrives>`, `ground` |
| Somebody falls | `fall-<armor>`, `fall` |
| Somebody [burns as in a cartoon](let-somebody-burn-in-a-cartoon.md) | `burnt-leap` or `magic-fire`, `burnt-poof`, `burnt-heap` or `fall` |
| A chest is struck, something breaks, a trap goes off | `smash`, `break`, `trap` |
| Somebody can go up a level | `level-up`. When it is played: [set-the-pace-of-levels.md](set-the-pace-of-levels.md) |

A cue of the stage carries its sounds along: `sounds: [{ at: 0.5, names: ['hit-bite', 'hit'] }]`, where `at` is a share of the time the cue takes. So they keep time with the movement at every pace, and stop with it.

**When a foot comes down**

Figures made of a model need nothing: the engine looks at the height of their feet in the clip. The model has to name them in `bones.feet`: [add-a-creature-model.md](add-a-creature-model.md). A figure that is drawn in code says it itself, in the seconds of its pose. Without it a foot comes down every 0.22 seconds.

```ts
tread: () => ({ at: [0.1, 0.35], every: 0.5 }),   // null: it has no feet
```

**How loud**

Running is louder than walking, and sneaking is a quarter of it. The one the player leads is heard in full, all others at half. What is at the side of the picture comes from that side, and what is far from its middle is quieter. Of a crowd only one foot in 45 milliseconds is heard. Only whom the player sees makes steps.

## Check

```sh
npx vitest run apps/studio/test/noises.test.ts packages/render/test/steps.test.ts
pnpm validate     # words of looks that nobody knows
```

Then listen: `pnpm dev`, walk over every kind of ground, and fight once.

## Pitfalls

- A word without a recording is no mistake, and the next name is taken. `step-stoen` sounds like `step`, and nobody complains.
- `surface` is asked for every step. Keep it cheap, and use the same shapes the ground is built of.
- Give a landscape a `surface` for its floors above the ground too, such as a jetty: the stage knows only decks and stairs of the scene.
- `sounds` of a weapon says what it is, not which file to play.
- Do not play a sound of a blow in a script as well. It is heard twice.
