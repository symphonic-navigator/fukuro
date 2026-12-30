// The code of a game: the folder it lies in, what the check says about it, and the fire show from its first spark to its end.
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isOn, paramFaults, SceneSchema, showFaults } from '@fukuro/crpg'
import { Calls, Shows, type GameView, type Person, type ShowStage, type Wanted } from '@fukuro/game'
import { Guest } from '@fukuro/render'
import { afterEach, describe, expect, it } from 'vitest'
import { fireShow, rim } from '../../../code/shows/fire-show.ts'
import { JETS, LOOP, LOUD, salvoOn, SONG } from '../../../code/shows/score.ts'
import { codeIn, filesOfCode } from '../code-folder.ts'
import { codeModule } from '../code-plugin.ts'
import { sceneProblems } from '../game-check.ts'
import { ENGINE, gameFolder } from '../game-folder.ts'

const made: string[] = []
afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })))
const HALL = `name: Hall\nsize: [10, 10]\nfloor: floor.flagstone\ncreatures: [{ key: brana, hero: fighter 3, at: [2, 2] }]\n`
function gameWith(code: string, scene = HALL): string {
  const dir = mkdtempSync(join(tmpdir(), 'fukuro-code-'))
  made.push(dir)
  writeFileSync(join(dir, 'game.yaml'), 'id: coded\nname: Coded\n')
  mkdirSync(join(dir, 'scenes'))
  mkdirSync(join(dir, 'code/files/sounds'), { recursive: true })
  writeFileSync(join(dir, 'scenes/hall.yaml'), scene)
  writeFileSync(join(dir, 'code/index.tsx'), code)
  writeFileSync(join(dir, 'code/files/sounds/bell.mp3'), 'ding')
  writeFileSync(join(dir, 'code/files/README.md'), 'not for the game')
  // What "pnpm install" links in a real game.
  symlinkSync(join(ENGINE, 'code/node_modules'), join(dir, 'node_modules'), 'dir')
  return dir
}

describe('the folder', () => {
  const CODE = `/** @jsxImportSource @fukuro/game */
import { defineCode } from '@fukuro/game'
export default defineCode((engine) => ({
  shows: engine.has('sounds/bell.mp3') ? [{ name: 'bells', doc: 'They ring.', params: { loud: { kind: 'number', doc: 'How loud' } }, run() {} }] : [],
  panels: [{ name: 'sign', doc: 'A sign.', place: 'top', show: () => <b>Hello</b> }],
  screens: [{ name: 'title', doc: 'The title.', scene: 'moon' }],
}))`
  it('a game brings its code and files, .tsx too', async () => {
    const dir = gameWith(CODE)
    const code = await codeIn(join(dir, 'code'))
    expect(code.problems).toEqual([])
    expect([code.shows, code.panels, code.screens].map((all) => all.map((one) => one.name))).toEqual([['bells', 'passing-storm'], ['sign'], ['title']])
    expect(Object.keys(filesOfCode(join(dir, 'code')))).toEqual(['sounds/bell.mp3'])
    expect(codeModule(join(dir, 'code'))).toContain('"sounds/bell.mp3": () => import(')
  })
  it('a game without code is fine', async () => {
    const code = await codeIn(join(tmpdir(), 'nowhere'))
    expect([code.problems, [code.shows, code.looks].map((all) => all.map((one) => one.name))]).toEqual([[], [['passing-storm'], ['hand-drawn']]])
    expect(codeModule(join(tmpdir(), 'nowhere'))).toContain('code: undefined')
  })
  it('the check says what is wrong', async () => {
    const said = async (scene: string, code = CODE) => (await sceneProblems(gameFolder(gameWith(code, HALL + scene)))).join('\n')
    expect(await said('')).toMatch(/the screen "title" wants the scene "moon", which is not there. There are: hall/)
    expect(await said('shows: [{ show: drums }]')).toMatch(/there is no show "drums". There are: bells, passing-storm/)
    expect(await said('shows: [{ show: bells, with: { loud: 1 }, area: attic }]')).toMatch(/runs in the area "attic", which is not in "music-areas". There are none/)
    expect(await said('shows: [{ show: bells }]')).toMatch(/"bells" needs "loud": How loud/)
    expect(await said('shows: [{ show: bells, with: { loud: 1 }, when: { state: state.night } }]')).toMatch(/asks for "state.night", but the scene has no story/)
    expect(await said('look: painted')).toMatch(/no look "painted". There are: hand-drawn/)
    expect(await said('', 'export default 3')).toMatch(/has to export defineCode/)
    expect(await said('', 'throw new Error("oh no")')).toMatch(/code\/index.ts: oh no/)
  })
})
describe('shows in a scene', () => {
  it('run by mode and by a state of the story', () => {
    const [it] = SceneSchema.parse({ name: 'Hall', size: [10, 10], shows: [{ show: 'bells', during: 'fight', when: { state: 'state.night' } }] }).shows
    const night = (value: unknown) => () => value
    expect([isOn(it!, 'fight', night(true)), isOn(it!, 'calm', night(true)), isOn(it!, 'fight', night(false)), isOn(it!, 'fight', night(undefined))]).toEqual([true, false, false, false])
    const inside = { show: 'bells', area: 'hut', with: {} }
    expect([isOn(inside, 'calm', night(true), ['yard', 'hut']), isOn(inside, 'calm', night(true), ['yard']), isOn(inside, 'calm', night(true))]).toEqual([true, false, false])
  })
  it('get what fits their parameters', () => {
    const params = { who: { kind: 'who', doc: '' }, glow: { kind: 'color', doc: '', default: '#ffffff' } } as const
    expect(paramFaults('It', params, { who: 'boss' }, ['boss'])).toEqual([])
    expect(paramFaults('It', params, { who: 'cat', glow: 'red' }, ['boss'])).toHaveLength(2)
    expect(showFaults({ shows: [], creatures: [] }, { shows: [], looks: [] })).toEqual([])
  })
})
describe('the fire show', () => {
  it('its score: everything on the drop, then four bars that repeat', () => {
    expect(salvoOn(-1, 1)).toBeNull()
    expect(salvoOn(0, 1)!.jets).toHaveLength(JETS)
    // The wave: four quarters of the hall, one after the other, and all of them together are the hall.
    expect([4, 5, 6, 7].flatMap((beat) => salvoOn(beat, 1)!.jets)).toEqual(Array.from({ length: JETS }, (_, i) => i))
    expect([salvoOn(17, 1), salvoOn(20, 1)!.jets.length, salvoOn(20, LOUD / 2)!.jets.length]).toEqual([null, JETS / 4, JETS])
    // 16 bars of 4 beats at 144 beats a minute.
    expect(LOOP[1] - LOOP[0]).toBeCloseTo((64 * 60) / 144)
  })
  it('its jets stand along the walls', () => {
    for (const [x, z] of rim([24, 20], JETS)) expect(Math.min(x - 1.5, z - 1.5, 22.5 - x, 18.5 - z)).toBeCloseTo(0)
  })
  it('waits for the boss to be worn down, holds its breath, drops, and goes out with the boss', async () => {
    const guests: Guest[] = []
    const problems: string[] = []
    const person = (id: string, health: number): Person => ({ id, key: id, character: null, name: id, side: 'monsters', mine: false, hp: health * 100, maxHp: 100, health, up: health > 0, marks: {} })
    const view = (health: number, mode: GameView['mode'] = 'fight'): GameView => ({ scene: 'Hall', mode, round: 1, turn: null, hour: 12, day: 1, people: [person('boss', health)], state: () => undefined })
    const show = fireShow({ version: 1, has: () => false, file: async () => new ArrayBuffer(0) })
    let stage!: ShowStage
    const shows = new Shows([{ ...show, run: (it) => { stage = it; return show.run(it) } }], {
      banner() {},
      guest: () => { const guest: Guest = new Guest({ left: () => guests.splice(guests.indexOf(guest), 1), lights: () => true }); guests.push(guest); return guest },
      quality: () => 'low', lightning: () => 0, inside: () => false, strike: () => true, sound() {}, scene: () => SceneSchema.parse({ name: 'Hall', size: [24, 20], props: [{ asset: 'prop.fire-pillar', at: [5, 5] }] }),
      camera: () => null, place: () => ({ x: 12, y: 8, height: 0 }), audio: async () => null, track: () => null, file: () => null, playing: () => null, tempos: {}, calm: () => false, changed: () => {},
    }, new Calls((text) => problems.push(text)))
    const wanted: Wanted[] = [{ key: '0', show: 'fire-show', with: { boss: 'boss', share: 0.5 } }]
    const go = async (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { for (const guest of [...guests]) guest.step(0.05, t); await Promise.resolve(); await Promise.resolve() } }
    shows.follow(wanted, view(1))
    await go(2)
    expect([shows.music, guests[0]!.state.house]).toEqual([false, 1])
    shows.follow(wanted, view(0.6))
    expect(shows.music).toBe(false)
    shows.follow(wanted, view(0.5))
    await go(1.5)
    // The breath: the song has the stage, and the lights of the hall are nearly out.
    expect([shows.music, guests[0]!.state.house]).toEqual([true, expect.closeTo(0.06)])
    await go(SONG.drop - SONG.breath)
    expect(guests[0]!.state.house).toBeCloseTo(0.3)
    expect(stage.group.children.length).toBeGreaterThan(0)
    shows.follow(wanted, view(0))
    await go(3)
    expect([shows.music, guests[0]!.state.house, problems]).toEqual([false, 1, []])
    shows.follow([], view(0, 'calm'))
    expect(guests).toEqual([])
  })
})
