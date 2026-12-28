# Add a slot, a kind of damage, a school, a coin or a light

Use this when your game wants a place for a bandolier, damage by steam, a school of tides, other money, or a light of its own for a scene. Every game begins with the lists of the rulebook, also with `base: nothing`. It adds to them, changes them, or leaves them out, as with any other definition.

## Files

| File | What you do there |
|---|---|
| `content/slots/<name>.yaml` | A place on the body for one thing |
| `content/damage-types/<name>.yaml` | What hurts |
| `content/schools/<name>.yaml` | What magic is made of |
| `content/coins/<name>.yaml` | What one pays with |
| `content/moods/<name>.yaml` | The light of a scene |
| `game.yaml` | `without:` leaves some out |
| `packages/rules/src/basics.ts` | What every game begins with. Read it to see all fields; do not add anything of a game |

## Steps

1. `pnpm new slot "Bandolier"` makes the file. The same goes for `damage-type`, `school`, `coin` and `mood`. Everything else names them by the last part of the id: `types: [steam]`, not `damage-type.steam`.

2. A slot. `takes` is what goes into it, the `slot:` of items. Without it that is its own name.

   ```yaml
   id: slot.bandolier
   name: Bandolier
   side: below        # beside the figure: left, right or below
   order: 2
   glyph: belt
   quick: true        # can be changed in a fight, as a move action
   ```

   A third ring is `takes: [ring]`. A thing for the slot says `slot: bandolier`. Several bandoliers on one body are several slots that take the same.

3. A kind of damage. Weapons, attacks and spells name it. `resist.steam`, `immune.steam` and `vulnerable.steam` are there with it.

   ```yaml
   id: damage-type.steam
   name: Steam
   glyph: drop
   color: "#d8e4ea"
   ```

   With `physical: true` it is like a blow: damage reduction works against it, energy resistance does not.

4. A school. `special: false` means that nobody can choose it for a feat such as Spell Focus.

   ```yaml
   id: school.tides
   name: Tides
   glyph: spiral
   color: "#2a6f97"
   ```

5. Coins. Prices in the content stay as they are: a price of 1 is worth 100. The coins only say how a sum is written. Leave out those of the rulebook with `without: [coin.*]` in `game.yaml`.

   ```yaml
   id: coin.scrip
   name: Company scrip
   short: scrip
   worth: 100
   ```

6. A light. In a scene: `mood: furnace-light`.

   ```yaml
   id: mood.furnace-light
   name: Light of the furnace
   light: { open: dim, roofed: normal }   # what people can see by: bright, normal, dim, dark
   hour: 21                               # what time a scene begins that does not say so
   sky: "#5b78b8"                         # light from above
   ground: "#7a3a1c"                      # light from below
   ambient: 0.6                           # how much of both
   sun: "#ffb283"                         # the one light that throws shadows
   sunLevel: 0.7
   sunFrom: [-10, 9, -6]                  # right, up, towards us
   fog: "#140c08"                         # what lies behind everything
   lamps: 1                               # how bright lamps are
   exposure: 1.15
   ```

7. Change one of those that are there: `change: slot.cloak` with only what is different. Leave some out: `without: [school.*, slot.feet]`. The star stands for all of a kind.

**What the party can carry.** Two ways, and neither needs a slot:

- A thing in the bag that makes room: `room: 100` on the item, in pounds. Two of them make room twice.
- A feat, an ancestry, or something worn: `modifiers: [{ stat: carry, value: 200 }]`.

## Check

```sh
pnpm validate                   # "… definitions, all fine."
```

A name nobody knows is found, with a guess: `there is no slot that takes "bandoleer", did you mean "bandolier"?`. In the Studio: the slot is on the page **Gear**, the light in the list **Light** of the scene.

## Pitfalls

- Signs and pictures of slots, kinds of damage and schools: [say-what-things-look-like.md](say-what-things-look-like.md).
- `main-hand` and `off-hand` are more than slots: the rules attack with them. Keep them, unless nobody in your game holds anything.
- `slashing`, `piercing`, `bludgeoning`, `positive`, `negative` and `force` have rules of their own. Another name does not get those: use `physical`, or a feature.
- Saves know slots. What was worn in one that is gone lies in the bag after loading.
- A symbol nobody has drawn becomes a star: [add-a-symbol.md](add-a-symbol.md).
