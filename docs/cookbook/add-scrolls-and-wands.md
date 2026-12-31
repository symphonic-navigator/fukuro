# Add scrolls and wands

Use this when a scroll or wand should lie in a chest or a shop, when a spell should have none, or when a game has another kind of thing that carries spells: runes, bombs, songs in a bottle.

Every spell has a scroll, and every spell up to level 4 a wand. Nobody writes them. A new spell has them at once.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/items/scroll.yaml`, `wand.yaml` | The patterns: one item for each spell. In a game: `content` |
| `packages/rules/src/devices.ts` | Who can use a thing, and what happens. Only for a new kind of hurdle |

## Steps

1. Use them wherever items are named. The name is that of the spell:

   ```yaml
   items: [{ item: item.scroll-of-fireball }, { item: item.wand-of-sleep, charges: 12 }]
   ```

   Without `charges` a wand is full.

2. A new kind of thing is a file with `each: spell`. `{spell}` is the name of the spell. This one makes `item.rune-of-shield` and all the others:

   ```yaml
   id: item.rune
   each: spell
   upTo: 2
   except: [action.web]
   name: Rune of {spell}
   text: "A pebble with a sign on it. Anybody can break it, and it casts {spell}."
   slot: none
   tags: [rune]
   aims: true
   provokes: false
   price: "40 * spell.level * caster.level"
   ```

   | Field | What it says |
   |---|---|
   | `upTo`, `except` | Spells there is none for |
   | `aims` | It is aimed as the spell is. Without it, it works on whoever uses it, like a potion |
   | `provokes` | Enemies next to its user may strike. `true` if you leave it out |
   | `charges` | How often it works. Left out: once |
   | `reader` | Who can use it: those with the spell on a list. `skill` and `dc` for the others, `level: true` for a check if it is too difficult. Left out: everybody |
   | `teaches` | It can be copied into a written spellbook |
   | `madeWith` | Whoever has this feature makes it out of a spell that is ready. Left out: nobody can |
   | `price` | In gold pieces. A cantrip counts as level 0.5 |

   Without `aims` it also stands on the page **Potions** by itself, on the wheel of RT and with Shift I, on the road and in a fight: a sweet, a salve, an elixir. What has the tag `potion` comes first and is drunk. The rest stands below, under "Also for yourself", and is used. Nothing in the engine has to name it.

3. A single one of its own is a normal item with the same ID. It wins over the pattern. To drop them all, a game puts the pattern into `without`: `[item.wand]`.

4. Heroes make their own with a feature that `madeWith` names. It needs nothing but a name, and may ask for `casting`, the highest caster level somebody has:

   <!-- from: packages/rules-data/content/feats/scribe-scroll.yaml -->
   ```yaml
   prerequisites: [{ value: casting, min: 1 }]
   ```

   It takes the spell for the day, and half the price from the purse. The page Spells has a button for it as soon as somebody has the feature. A game without it puts `feature.scribe-scroll` into `without`, and writes the patterns and classes that name it anew. A wizard of a game that only wants no scrolls made gives the pattern again without `madeWith`.

5. In code, `make-item` makes one, `makeable` lists what somebody could make out of a spell, and `makingProblem` says why not. `use-item` takes `targets` and `at`, as a spell does. `copy-spell` writes a scroll into a book and uses it up.

## Check

```sh
npx vitest run packages/rules-data/test/devices.test.ts
pnpm validate
pnpm explain item.scroll-of-fireball
```

- The last one shows the scroll with its price.

## Pitfalls

- The caster level is the lowest that will do: a wand of Fireball rolls 5d6, whoever holds it. A stronger one is an item of its own with `useLevel`.
- Who fails to make it work loses the action, not the thing.
- Enemies don't use scrolls and wands yet. Give them the spell.
- The picture comes from the tag, `scroll` or `wand`. A new kind needs one: [draw-an-item.md](draw-an-item.md).
