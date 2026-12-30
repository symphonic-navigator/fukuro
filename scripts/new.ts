// pnpm new <kind> <name>: writes a small, valid definition to start from. In a game it goes into the content of the game.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { ENGINE, gameFolder } from '../apps/studio/game-folder.ts'
import { PAGE_IDS, WINDOW_IDS } from '../packages/game/src/contract.ts'
import { copyable, copyOf } from '../apps/studio/parts-folder.ts'
import { FIRST_INDEX, importOf, withOwn } from '../apps/studio/src/own-parts.ts'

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
  ancestry: { folder: 'ancestries', prefix: 'ancestry', body: 'size: medium\nspeed: 30\nsubtypes: []\nscores: { str: 2, wis: 2, int: -2 }\nfeatures: []\nalternates: []\nlook: { body: { height: { times: 1.05 } } }\n' },
  background: { folder: 'backgrounds', prefix: 'background', body: 'line: "I did something else before."\ngroup: Somewhere\norder: 10\nglyph: star\nfeatures: []\n' },
  'background-gift': { folder: 'background-gifts', prefix: 'feature', body: 'kind: background\nmodifiers:\n  - { stat: skill.survival, value: 1, type: trait }\n' },
  hero: { folder: 'heroes', prefix: 'hero', body: 'ancestry: ancestry.human\nclass: class.fighter\nscores: { str: 16, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }\nfreeScore: str\nfeats: { 1: [feature.power-attack, feature.toughness] }\nchoices: { bonus-feat: { 1: [feature.improved-initiative] } }\nskills: [climb, swim]\nequipment: [{ item: item.longsword }, { item: item.chainmail }]\nlooks: { figure: figure.person-woman, hair: "#6b3a1e", outfit: leather }\n' },
  'hero-kind': { folder: 'hero-kinds', prefix: 'hero-kind', body: 'can: [Say in a few words what they are good at]\nclass: class.fighter\nscores: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 }\nfreeScore: str\nfeats: [feature.power-attack, feature.toughness, feature.dodge]\nchoices: { bonus-feat: [feature.improved-initiative, feature.cleave] }\nskills: [climb, swim, intimidate, survival]\nequipment: [{ item: item.longsword }, { item: item.chainmail }]\nlook: { outfit: leather }\n' },
  skill: { folder: 'skills', prefix: 'skill', body: 'ability: wis\narmor: false\nuntrained: true\n' },
  leaning: { folder: 'leanings', prefix: 'leaning', body: 'low: { name: broken }\nhigh: { name: kept }\nsteps:\n  - { id: bound-by-word, name: Bound by their word, from: 60, until: 40 }\n' },
  kind: { folder: 'kinds', prefix: 'kind', body: 'under: kind.humanoid\ntraits: []\nvalues: { courage: 0.5 }\n' },
  trait: { folder: 'traits', prefix: 'trait', body: 'values: { caution: 0.8, distance: 30 }\n' },
  meaning: { folder: 'meanings', prefix: 'meaning', body: 'worth: { shoot: 0.3 }\nsign: "◆"\n' },
  term: { folder: 'terms', prefix: 'term', body: 'also: [another spelling]\n' },
  slot: { folder: 'slots', prefix: 'slot', body: 'side: right\norder: 10\nglyph: star\n' },
  'damage-type': { folder: 'damage-types', prefix: 'damage-type', body: 'glyph: star\ncolor: "#dfe6ff"\n' },
  school: { folder: 'schools', prefix: 'school', body: 'glyph: star\ncolor: "#dfe6ff"\n' },
  coin: { folder: 'coins', prefix: 'coin', body: 'short: co\nworth: 100\n' },
  difficulty: { folder: 'difficulties', prefix: 'difficulty', body: 'order: 35\nsettings: { cleverness: 1.4 }\n' },
  'difficulty-row': { folder: 'difficulties', prefix: 'difficulty-row', body: 'group: On the way\norder: 90\nsetting: rest\nbeyond: stricter\noptions:\n  - { value: anywhere, name: Anywhere }\n  - { value: camps, name: Only at camps }\n' },
  mood: { folder: 'moods', prefix: 'mood', body: 'light: { open: normal, roofed: normal }\nsky: "#7f95c4"\nground: "#33291f"\nambient: 0.75\nsun: "#9fb6e6"\nsunLevel: 0.9\nsunFrom: [-7, 16, 5]\nfog: "#0a0c12"\n' },
  reaction: { folder: 'reactions', prefix: 'reaction', body: 'cue: A blow hits you\nverb: Turn it aside\non: attack.hit\nas: target\ncost: immediate\nhandler: parry\n' },
  ground: { folder: 'grounds', prefix: 'ground', body: 'lasts: 3\ndifficult: false\ntouched:\n  water: { becomes: nothing }\non:\n  ground.felt: { handler: harm-bearer, params: { dice: 1d4, type: acid } }\nglyph: drop\nlook: { like: water, color: "#5a7a1d" }\n' },
  trap: { folder: 'traps', prefix: 'trap', body: 'notice: { dc: 20 }\ndisarm: { dc: 20 }\ncr: 1\non:\n  trap.sprung: { handler: trap-attack, params: { attack: 10, dice: 1d6, type: piercing, ranged: true } }\nlook: { color: "#e0602c" }\n' },
  creature: { folder: 'creatures', prefix: 'creature', body: 'cr: 1\ntype: animal\nalignment: N\nsize: medium\nspeed: 30\nscores: { str: 13, dex: 13, con: 13, int: 2, wis: 10, cha: 6 }\nhitDice: 2\nhitDie: 8\nbab: 1\nsaves: { fort: 3, ref: 3, will: 0 }\nnaturalArmor: 1\nattacks: [{ name: Bite, damage: 1d6, types: [piercing, slashing, bludgeoning] }]\nfeatures: [feature.natural-weapons]\n' },
  ...Object.fromEntries(Object.entries(FEATURE_FOLDERS).map(([kind, folder]) => [kind, { folder, prefix: 'feature', body: `kind: ${kind}\n${kind === 'choice' ? 'tags: [the-tag-of-the-choice]\n' : ''}modifiers:\n  - { stat: attack, value: 1${kind === 'item-property' ? ', when: { using: this-item }' : ''} }\n` }])),
}
const PAGE = (id: string, name: string) => `/** @jsxImportSource @fukuro/game */
// A page of the book: docs/cookbook/bring-your-own-page.md
import { definePart } from '@fukuro/game'
import { Bar, Face, Heading, Lines, Page, Row, Scroll } from '@fukuro/game/ui'

export default definePart({
  id: '${id}',
  doc: 'Say in one sentence what one sees here.',
  page: { name: ${JSON.stringify(name)}, glyph: 'star' },
  places: ['${id}.person'],
  show: ({ party, choose, chosen }) => (
    <Page name="${id}">
      <Scroll>
        <Heading>${name}</Heading>
        {party.map((it, i) => (
          <Row key={it.id} data-about={it.id} data-deed="Look at" data-ui-start={i === 0 ? '' : undefined} on={chosen === it.id} onClick={() => choose(it.id)}>
            <Face id={it.id} size={6} />
            <span className="words"><b>{it.name}</b><Bar value={it.health} /><Lines at="${id}.person" about={it.id} /></span>
          </Row>
        ))}
      </Scroll>
    </Page>
  ),
})
`
const [kind, ...words] = process.argv.slice(2)
const interfaced = kind === 'look' || kind === 'part'
const template = interfaced ? undefined : TEMPLATES[kind ?? '']
if (!interfaced && !template || words.length === 0) {
  console.error(`pnpm new <kind> <name>\nKinds: ${[...Object.keys(TEMPLATES), 'look', 'part'].join(', ')}\nPages of the engine that "part" copies: ${copyable().join(', ')}. Any other name is a page more.`)
  process.exit(1)
}
const name = words.join(' ')
const slug = name.toLowerCase().normalize('NFD').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const variable = slug.replace(/-(.)/g, (_, letter: string) => letter.toUpperCase())
const place = process.env['FUKURO_GAME'] ? gameFolder().dir : null
const index = `${place ?? ENGINE.replace(/\/$/, '')}/code/index.ts`
/** The code of the game with the new part in it. Null: only a person can put it there. */
const listed = [index, `${index}x`].find(existsSync)
const brought = kind !== 'part' ? null : listed ? withOwn(readFileSync(listed, 'utf8'), slug) : FIRST_INDEX(slug)
const { file, text, next } = template ? {
  file: `${place ?? `${ENGINE}packages/rules-data`}/content/${template.folder}/${slug}.yaml`,
  text: `id: ${template.prefix}.${slug}\nname: ${JSON.stringify(name)}\ntext: Say in one or two short sentences what it does.\n${template.body}`,
  next: 'edit it, then run pnpm validate.',
} : kind === 'part' ? {
  file: `${place ?? ENGINE.replace(/\/$/, '')}/code/parts/${slug}.tsx`,
  text: copyOf(slug) ?? PAGE(slug, name),
  next: brought === null ? `in ${listed!.slice(listed!.lastIndexOf('code/'))} write "${importOf(slug)}", and put ${variable} into "parts: […]".` : `pnpm dev shows it. ${listed ? 'It stands in "parts" of code/index.ts' : 'code/index.ts is new as well and brings it into the game'}.`,
} : {
  // A look of the interface: docs/cookbook/bring-your-own-look.md
  file: `${place ?? ENGINE.replace(/\/$/, '')}/interface/${slug}/look.yaml`,
  text: `name: ${JSON.stringify(name)}\ndoc: Say in one sentence what it looks like.\nbased-on: driftwood\ncolors: { lamp: "#ffcf7a", night: "#0b1719" }\n`,
  next: `write "interface: ${slug}" into game.yaml, and put pictures into the folder "frames" beside it.`,
}
if (kind === 'part' && ([...PAGE_IDS, ...WINDOW_IDS] as readonly string[]).includes(slug) && !copyable().includes(slug)) {
  console.error(`The page "${slug}" cannot be copied yet. These can: ${copyable().join(', ')}. To hand another one over: docs/cookbook/hand-a-page-over.md\nYour own "${slug}" from scratch: take "pnpm new part my-page" and give it the id "${slug}".`)
  process.exit(1)
}
if (existsSync(file)) {
  console.error(`${file} already exists.`)
  process.exit(1)
}
mkdirSync(dirname(file), { recursive: true })
writeFileSync(file, text)
if (brought !== null) writeFileSync(listed ?? index, brought)
console.log(`Written: ${file}\nNext: ${next}`)
