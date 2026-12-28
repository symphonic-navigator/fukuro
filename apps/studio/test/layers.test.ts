// Engine, game and mods lie on top of each other. Whoever lies above wins at the same name, in every kind of folder.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runSettingsOf } from '@fukuro/crpg'
import { defineCode, openCode, type OpenCode, type Part } from '@fukuro/game'
import { openGame, sceneProblems } from '../game-check.ts'
import { ENGINE, gameFolder, placesIn } from '../game-folder.ts'
import { game as gamePlugin } from '../game-plugin.ts'
import { interfaceIn } from '../interface-folder.ts'
import { movementFiles } from '../movements-plugin.ts'
import { musicModule } from '../music-plugin.ts'
import { lift, missingMods, missingWords, stamp } from '../src/game/save-steps.ts'
import { layCode } from '../src/story/library.ts'

const place = mkdtempSync(join(tmpdir(), 'fukuro-'))
const [dir, mod] = [join(place, 'game'), join(place, 'mod')]
const write = (path: string, text: string) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text) }
beforeAll(() => {
  cpSync(new URL('other-game', import.meta.url), dir, { recursive: true })
  cpSync(new URL('other-mod', import.meta.url), mod, { recursive: true })
  mkdirSync(join(dir, 'node_modules/@fukuro'), { recursive: true })
  symlinkSync(join(ENGINE, 'stories'), join(dir, 'node_modules/@fukuro/stories'))
  symlinkSync(join(ENGINE, 'packages/game'), join(dir, 'node_modules/@fukuro/game'))
})
afterAll(() => rmSync(place, { recursive: true, force: true }))
/** Another mod, made of these files. */
let count = 0
const modWith = (files: Record<string, string>, about = ''): string => {
  const at = join(place, `mod-${++count}`)
  write(join(at, 'mod.yaml'), `id: extra\nname: Extra\n${about}`)
  for (const [path, text] of Object.entries(files)) write(join(at, path), text)
  return at
}

describe('a mod on top of a game', () => {
  it('changes single things, brings new ones, and says who covers whom', async () => {
    const { content, covers, faults, library } = await openGame(gameFolder(dir, [mod]))
    expect(faults).toEqual([])
    const [sword, plain] = [content.item('item.longsword'), (await openGame(gameFolder(dir))).content.item('item.longsword')]
    expect(sword).toMatchObject({ name: 'Brass Boarding Sword', slot: plain.slot, weapon: { ...plain.weapon, crit: [18, 2] } })
    expect(sword.tags).toEqual([...plain.tags, 'brass'])
    expect(content.has('item.brass-lantern')).toBe(true)
    expect(covers).toContainEqual({ id: 'item.longsword', by: 'brass', over: 'Cinder Line', how: 'changed' })
    expect(covers).toContainEqual({ id: 'stories/beginning: character.gatekeeper', by: 'brass', over: 'Cinder Line', how: 'changed' })
    const story = library.find('beginning')!
    expect(story.content.get('character', 'character.gatekeeper').name).toBe('The Polite Gatekeeper')
    // The settings of the mod lie above those of the story, which wants a night by the rulebook.
    expect(runSettingsOf(story.content.settings)).toMatchObject({ steps: 40, fight: 120 })
    expect(story.content.settings.night).toBe('all')
  })
  it('passes the check of the game, playthroughs and all', () => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(ENGINE, 'scripts/game.ts'), dir, 'check', '--with', mod], { encoding: 'utf8' })
    expect([status, stderr]).toEqual([0, ''])
    expect(stdout).toContain('1 of 1 playthroughs pass')
  }, 60_000)
  it('covers whole scenes, music and movements by the names of their files', async () => {
    const above = gameFolder(dir, [modWith({
      'scenes/first-scene.yaml': 'name: Another First Scene\nsize: [12, 9]\nfloor: floor.flagstones\nmood: cellar\nwalls: []\ncreatures: []\n',
      'music/night.yaml': 'tracks: [a]\n', 'music/scripts.ts': 'export const scripts = []\n', 'movements/uses.yaml': 'creature.wolf: { sit: lie }\n',
    })])
    const { scenes, covers } = await openGame(above)
    expect(scenes['first-scene']).toContain('Another First Scene')
    expect(covers).toContainEqual({ id: 'scenes/first-scene', by: 'extra', over: 'Cinder Line', how: 'anew' })
    expect(musicModule(placesIn(above, 'music'))).toContain('scripts: [...scripts0]')
    expect(movementFiles(placesIn(above, 'movements')).game!['uses']).toContain('sit: lie')
    // Where the Studio writes stays the folder of the game.
    expect(above.scenes).toBe(join(dir, 'scenes'))
  })
  it.each([
    ['content/axe.yaml', 'id: item.axe\nname: Axe\nslot: none\n', 'something new of a mod carries its name: "item.extra-axe"'],
    ['content/axe.yaml', 'change: item.longswort\nname: Axe\n', 'nothing to change here, did you mean "item.longsword"?'],
    ['content/axe.yaml', 'change: item.longsword\ndrop: { tags: [soft] }\n', 'there is no "soft" to take away'],
    ['scenes/hall.yaml', 'name: Hall\nsize: [12, 9]\nfloor: floor.flagstones\nmood: cellar\nwalls: []\ncreatures: []\n', 'scenes/hall: something new of a mod carries its name: "extra-hall"'],
  ])('hears what is wrong in %s', async (path, text, message) => {
    await expect(sceneProblems(gameFolder(dir, [modWith({ [path]: text })])).then((it) => { throw new Error(it.join('\n')) })).rejects.toThrow(message)
  })
  it('is refused if it is for another game, or there twice', () => {
    expect(() => gameFolder(dir, [modWith({}, 'games: [moon]\n')])).toThrow('is for other games: moon')
    expect(() => gameFolder(dir, [mod, mod])).toThrow('two mods "brass"')
    expect(() => gameFolder(dir, [dir])).toThrow('no mod.yaml')
  })
  it('of two mods the upper one wins, and may change what the lower one brought', async () => {
    const above = modWith({ 'content/lantern.yaml': 'change: item.brass-lantern\nprice: 1\n' })
    expect((await openGame(gameFolder(dir, [mod, above]))).content.item('item.brass-lantern')).toMatchObject({ name: 'Brass Lantern', price: 1 })
  })
})

describe('code in layers', () => {
  const part = (id: string, name: string, more: object = {}): Part => ({ id, doc: name, show: () => null, ...more })
  const lay = (below: OpenCode, make: object, mod: string | null = 'extra') => openCode(defineCode(() => make as never), undefined, { code: below, mod })
  const base = openCode(defineCode(() => ({ parts: [part('stars', 'Ours', { page: { name: 'Stars', glyph: 'map' } })] as never, css: '.a {}', tempos: { a: 1 } as never })))
  it('covers by name, and keeps what it covers for when it breaks', () => {
    const { parts, css, problems } = lay(base, { parts: [part('stars', 'Theirs')], css: '.b {}' })
    expect(problems).toEqual([])
    expect(css).toBe('.a {}\n.b {}')
    expect(parts).toMatchObject([{ id: 'stars', doc: 'Theirs', page: { name: 'Stars' }, below: { doc: 'Ours' } }])
  })
  it('wants the name of the mod on new things, but not on pages of the engine', () => {
    expect(lay(base, { parts: [part('camp', 'Camp')], panels: [{ name: 'moon' }] }).problems).toEqual(['code: "moon" in panels: something new of a mod carries its name: "extra-moon".'])
  })
  it('broken code of a mod costs only the mod', () => {
    const { parts, problems } = openCode(defineCode(() => { throw new Error('no') }), undefined, { code: base, mod: 'extra' })
    expect([parts.length, problems]).toEqual([1, ['code/index.ts: no']])
  })
  it('code of stories adds up by name', () => {
    const [a, b] = [{ name: 'tide', doc: 'a' }, { name: 'tide', doc: 'b' }]
    expect(layCode([{ hooks: [a as never], words: { interactions: ['pray'] } }, { hooks: [b as never], words: { interactions: ['pray', 'sing'] } }])).toMatchObject({ hooks: [b], words: { interactions: ['pray', 'sing'] } })
  })
  it('a mod moves one piece and leaves the others where the game wants them', () => {
    write(join(dir, 'interface/layout.yaml'), 'party: { at: left, size: 1.2 }\nnews: { hide: true }')
    const extra = modWith({ 'interface/layout.yaml': 'party: { at: right }' })
    expect(interfaceIn(placesIn(gameFolder(dir, [extra]), 'looks')).layout).toEqual({ party: { at: 'right', size: 1.2 }, news: { hide: true } })
    rmSync(join(dir, 'interface'), { recursive: true })
  })
  it('lines add up, and the same name at the same place is the same line', () => {
    const line = (name: string, script: string) => `- { at: hero.facts, name: ${name}, script: ${script} }\n`
    write(join(dir, 'interface/lines.yaml'), line('Bond', 'a') + line('Fame', 'a'))
    const extra = modWith({ 'interface/lines.yaml': line('Bond', 'b') })
    expect(interfaceIn(placesIn(gameFolder(dir, [extra]), 'looks')).lines.map((it) => [it.name, it.script])).toEqual([['Fame', 'a'], ['Bond', 'b']])
    rmSync(join(dir, 'interface'), { recursive: true })
  })
})

describe('saves', () => {
  const brass = { id: 'brass', name: 'Brass and Steam', version: '0.2.0' }
  const game = { id: 'other-game', version: '0.1.0', steps: [] }
  it('know the mods they were played with, in their order', () => {
    expect(gamePlugin(gameFolder(dir, [mod])).load('\0virtual:game')).toContain(JSON.stringify({ mods: [brass] }).slice(1, -1))
    expect(stamp({ ...game, mods: [brass] }).played).toEqual({ id: 'other-game', version: '0.1.0', step: 0, mods: [brass] })
    expect(stamp(game).played).not.toHaveProperty('mods')
  })
  it('say what is missing before they are opened, and forget it afterwards', () => {
    const save = { ...stamp({ ...game, mods: [brass] }) }
    expect(missingMods(save, { mods: [brass] })).toEqual([])
    expect(missingMods(save, {})).toEqual([brass])
    expect(missingWords([brass])).toContain('This was played with "Brass and Steam" 0.2.0, which is not here.')
    expect(missingMods({}, {})).toEqual([])
    expect(lift(save, game)).toMatchObject({ ok: true, save: { played: { id: 'other-game' } } })
  })
})
