// pnpm map <scene>: a scene from above, as text. Every overlay of the editor's map, for whoever has no eyes for it.
// pnpm map four-camps --overlay light --floor 1        --overlay ground|net|places|light|sight|mind, --floor by number or name
// pnpm map four-camps --overlay mind --of goblin       what a creature would do, and with --settings where its settings come from
// pnpm map four-camps --overlay sight --of guard --at 30   30 seconds after the beginning, --light day|night|dark|dim|normal|bright
// pnpm map four-camps --picture map.svg                the same as a picture
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { openGame } from '../apps/studio/game-check.ts'
import { gameFolder } from '../apps/studio/game-folder.ts'
import { Atlas, drawText, groundOf, OVERLAYS, pictureFile, type OverlayName, type Scene } from '../packages/crpg/src/index.ts'

const { values, positionals: [name] } = parseArgs({ allowPositionals: true, options: {
  overlay: { type: 'string' }, floor: { type: 'string', default: '0' }, of: { type: 'string' }, at: { type: 'string', default: '0' }, light: { type: 'string' },
  picture: { type: 'string' }, settings: { type: 'boolean', default: false },
} })
const fail = (text: string): never => { console.error(text); process.exit(1) }
if (!name) fail(`pnpm map <scene> [--overlay ${Object.keys(OVERLAYS).join('|')}] [--floor 1] [--of creature] [--at seconds] [--light night] [--settings] [--picture file.svg]`)
const game = await openGame(gameFolder())
const { content, catalog, code, factions } = game
let scene: Scene
try { scene = game.scene(name!) } catch (error) { fail((error as Error).message) }
const atlas = new Atlas(scene!, groundOf(scene!, catalog.footprint, catalog.land), content, catalog.footprint, { landOf: catalog.land, factions: factions(scene!), scripts: code.fights })
const overlay = values.overlay as OverlayName | undefined
if (overlay !== undefined && !(overlay in OVERLAYS)) fail(`--overlay is one of ${Object.keys(OVERLAYS).join(', ')}`)
const needs = overlay === 'sight' || overlay === 'mind' || values.settings
if (needs && !scene!.creatures.some((c) => c.key === values.of)) fail(`--of is one of ${scene!.creatures.map((c) => c.key).join(', ')}`)
const storey = atlas.storeys.findIndex((s, i) => String(i) === values.floor || s.name.toLowerCase() === values.floor.toLowerCase())
if (storey < 0) fail(`--floor is one of ${atlas.storeys.map((s, i) => `${i} (${s.name})`).join(', ')}`)
if (values.light !== undefined && !['day', 'night', 'dark', 'dim', 'normal', 'bright'].includes(values.light)) fail('--light is one of day, night, dark, dim, normal, bright')
const options = { storey, overlay, of: values.of, at: Number(values.at), light: values.light as 'day' | undefined }
if (values.settings) {
  const mind = atlas.mind(values.of!)!
  if (mind.trouble) console.log(mind.trouble)
  for (const s of mind.settings) console.log(`${s.name}: ${s.value}${s.pinned ? ` (pinned by ${s.pinned})` : ''}\n   ${s.from.map((f) => `${f.from} ${f.value}`).join(', ')}`)
} else if (values.picture) {
  writeFileSync(values.picture, pictureFile(atlas, options))
  console.log(`${values.picture}: ${atlas.storeys[storey]!.name}${overlay ? `, ${overlay}` : ''}`)
} else {
  console.log(drawText(atlas, options))
  if (atlas.storeys.length > 1) console.log(`Floors: ${atlas.storeys.map((s, i) => `${i} ${s.name}`).join(', ')}`)
}
