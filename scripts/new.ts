// pnpm new <kind> <name>: writes a small, valid definition to start from. In a game it goes into the content of the game.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { ENGINE, gameFolder } from '../apps/studio/game-folder.ts'

const FEATURE_FOLDERS: Record<string, string> = {
  feat: 'feats', 'class-feature': 'class-features', 'racial-trait': 'racial-traits', 'item-property': 'item-properties', condition: 'conditions',
  'spell-effect': 'spell-effects', 'mythic-ability': 'mythic-abilities', 'monster-ability': 'monster-abilities', stance: 'stances', choice: 'class-features',
}
const TEMPLATES: Record<string, { folder: string; prefix: string; body: string }> = {
  weapon: { folder: 'items', prefix: 'item', body: 'slot: weapon\ntags: [heavy-blades]\nweapon: { training: martial, hands: one, damage: 1d8, types: [slashing], crit: [19, 2] }\nprice: 15\n' },
  item: { folder: 'items', prefix: 'item', body: 'slot: neck\nfeatures: []\nprice: 1000\n' },
  potion: { folder: 'items', prefix: 'item', body: 'slot: none\ntags: [potion]\nuse: action.cure-light-wounds\nuseLevel: 1\nprice: 50\n' },
  spell: { folder: 'spells', prefix: 'action', body: 'target: { kind: creature, range: "25 + 5 * floor(caster.level / 2)" }\nsave: { type: ref, effect: half }\ndamage: [{ dice: 1d6, times: "min(5, caster.level)", type: fire }]\nspell: { lists: { wizard: 1 }, school: evocation, descriptors: [fire], resistance: true }\n' },
  action: { folder: 'actions', prefix: 'action', body: 'cost: standard\ntarget: { kind: self }\napply: []\n' },
  class: { folder: 'classes', prefix: 'class', body: 'hitDie: 8\nbab: three-quarters\ngoodSaves: [ref]\nskills: [perception]\ntable:\n  1: [feature.simple-weapons, feature.light-armor]\nchoices: {}\n' },
  path: { folder: 'paths', prefix: 'path', body: 'hitPoints: 4\ntable:\n  1: []\nchoices: {}\n' },
  archetype: { folder: 'archetypes', prefix: 'archetype', body: 'of: class.fighter\nremoves: [feature.bravery]\nadds:\n  2: []\n' },
  ancestry: { folder: 'ancestries', prefix: 'ancestry', body: 'size: medium\nspeed: 30\nsubtypes: []\nscores: { str: 2, wis: 2, int: -2 }\nfeatures: []\n' },
  skill: { folder: 'skills', prefix: 'skill', body: 'ability: wis\narmor: false\nuntrained: true\n' },
  leaning: { folder: 'leanings', prefix: 'leaning', body: 'low: { name: broken }\nhigh: { name: kept }\nsteps:\n  - { id: bound-by-word, name: Bound by their word, from: 60, until: 40 }\n' },
  kind: { folder: 'kinds', prefix: 'kind', body: 'under: kind.humanoid\ntraits: []\nvalues: { courage: 0.5 }\n' },
  trait: { folder: 'traits', prefix: 'trait', body: 'values: { caution: 0.8, distance: 30 }\n' },
  meaning: { folder: 'meanings', prefix: 'meaning', body: 'worth: { shoot: 0.3 }\nsign: "◆"\n' },
  creature: { folder: 'creatures', prefix: 'creature', body: 'cr: 1\ntype: animal\nalignment: N\nsize: medium\nspeed: 30\nscores: { str: 13, dex: 13, con: 13, int: 2, wis: 10, cha: 6 }\nhitDice: 2\nhitDie: 8\nbab: 1\nsaves: { fort: 3, ref: 3, will: 0 }\nnaturalArmor: 1\nattacks: [{ name: Bite, damage: 1d6, types: [piercing, slashing, bludgeoning] }]\nfeatures: [feature.natural-weapons]\n' },
  ...Object.fromEntries(Object.entries(FEATURE_FOLDERS).map(([kind, folder]) => [kind, { folder, prefix: 'feature', body: `kind: ${kind}\n${kind === 'choice' ? 'tags: [the-tag-of-the-choice]\n' : ''}modifiers:\n  - { stat: attack, value: 1${kind === 'item-property' ? ', when: { using: this-item }' : ''} }\n` }])),
}
const [kind, ...words] = process.argv.slice(2)
const template = kind === 'look' ? undefined : TEMPLATES[kind ?? '']
if (kind !== 'look' && !template || words.length === 0) {
  console.error(`pnpm new <kind> <name>\nKinds: ${[...Object.keys(TEMPLATES), 'look'].join(', ')}`)
  process.exit(1)
}
const name = words.join(' ')
const slug = name.toLowerCase().normalize('NFD').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const place = process.env['FUKURO_GAME'] ? gameFolder().dir : null
const { file, text, next } = template ? {
  file: `${place ?? `${ENGINE}packages/rules-data`}/content/${template.folder}/${slug}.yaml`,
  text: `id: ${template.prefix}.${slug}\nname: ${JSON.stringify(name)}\ntext: Say in one or two short sentences what it does.\n${template.body}`,
  next: 'edit it, then run pnpm validate.',
} : {
  // A look of the interface: docs/cookbook/bring-your-own-look.md
  file: `${place ?? ENGINE.replace(/\/$/, '')}/interface/${slug}/look.yaml`,
  text: `name: ${JSON.stringify(name)}\ndoc: Say in one sentence what it looks like.\nbased-on: driftwood\ncolors: { lamp: "#ffcf7a", night: "#0b1719" }\n`,
  next: `write "interface: ${slug}" into game.yaml, and put pictures into the folder "frames" beside it.`,
}
if (existsSync(file)) {
  console.error(`${file} already exists.`)
  process.exit(1)
}
mkdirSync(dirname(file), { recursive: true })
writeFileSync(file, text)
console.log(`Written: ${file}\nNext: ${next}`)
