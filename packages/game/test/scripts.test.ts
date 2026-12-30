import { defineHandler, buildContent, CORE, newGame, World, type ActionContext } from '@fukuro/rules'
import { describe, expect, test } from 'vitest'
import { z } from 'zod'
import { combatFaults, defineScript, impurities, openScripts } from '../src/scripts.ts'

const push = (name: string, run: () => void = () => {}) => defineScript({ name, at: 'turn.started', doc: 'For this test.', run })
const contentWith = (scripts: unknown) => buildContent([CORE, openScripts([{ layer: 'Mine', scripts }]).pack])

describe('the scripts of a game', () => {
  test('are sorted by who needs them', () => {
    const open = openScripts([{ layer: 'Mine', scripts: [
      push('push'), defineScript({ name: 'spell', at: 'action', doc: '', run() {} }),
      defineScript({ name: 'answers', at: 'options', doc: '', reads: ['state.a'], run() {} }), defineScript({ name: 'gate', at: 'preflight', doc: '', run: () => null }),
      defineScript({ name: 'charge', at: 'fight', doc: '', run: () => null }), defineScript({ name: 'by-mood', at: 'music', doc: '', run: () => null }), defineScript({ name: 'friends', at: 'line', doc: '', run: () => 3 }),
    ] }])
    const names = (all: readonly { name: string }[]) => all.map((it) => it.name)
    expect([open.pack.handlers!, open.hooks, open.fights, open.music, open.lines].map(names)).toEqual([['push', 'spell'], ['answers', 'gate'], ['charge'], ['by-mood'], ['friends']])
    expect([open.problems, open.pack.outside]).toEqual([[], true])
    expect(openScripts([]).pack.outside).toBeUndefined()
  })
  test('lie in layers: the game covers the engine, a mod covers both, and names what is new', () => {
    const above = { layer: 'mod:frost', scripts: [push('cleave'), push('push'), push('frost-bite'), push('bite')] }
    const { all, covers, problems } = openScripts([{ layer: 'Mine', scripts: [push('push'), push('cleave')] }, above], ['cleave', 'hurt'])
    expect(all.map((it) => it.name)).toEqual(['cleave', 'push', 'frost-bite', 'bite'])
    expect(covers.map(({ id, by, over }) => [id, by, over])).toEqual([['scripts/cleave', 'Mine', 'the engine'], ['scripts/cleave', 'frost', 'Mine'], ['scripts/push', 'frost', 'Mine']])
    expect(problems).toEqual(['scripts/bite: something new of a mod carries its name: "frost-bite".'])
  })
  test('say what is wrong with the list', () => {
    expect(openScripts([{ layer: 'Mine', scripts: { push: 1 } }]).problems).toEqual(['scripts/index.ts has to export "scripts", a list of what defineScript() gives back.'])
    expect(openScripts([{ layer: 'Mine', scripts: [push('a'), push('a'), defineHandler({ name: 'old', on: 'turn.started', doc: '', run() {} })] }]).problems).toEqual(['scripts/index.ts: there are two scripts "a".', 'scripts/index.ts: something in the list "scripts" was not made with defineScript().'])
    expect(() => defineScript({ name: 'moon', at: 'world' as 'turn.started', doc: '', run() {} })).toThrow('the script "moon" is for "world", which the engine does not call yet')
    expect(() => defineScript({ name: 'x', at: 'fight', doc: '', params: z.strictObject({}) as never, run: () => null })).toThrow('needs its params as a list')
  })
  test('change the fingerprint with their text, so that no open question is played on with other rules', () => {
    const [one, same, other] = [push('push', () => {}), push('push', () => {}), push('push', () => { throw new Error('changed') })].map((it) => contentWith([it]).fingerprint)
    expect(one).toBe(same)
    expect(one).not.toBe(other)
  })
  test('get what content passes in, with what is usual for the rest', () => {
    const seen: unknown[] = []
    const { pack } = openScripts([{ layer: 'Mine', scripts: [defineScript({
      name: 'burn', at: 'action', doc: '', params: { die: { kind: 'text', doc: 'The die', default: 'd6' }, times: { kind: 'number', doc: 'How often' } },
      run({ params, game }) { seen.push(params.die.length + params.times, game.scene, game.party.present) },
    })] }])
    const [handler] = pack.handlers!
    if (handler?.type !== 'action') throw new Error('no action')
    expect(() => handler.params.parse({ times: 'two' })).toThrow('expected number')
    expect(() => handler.params.parse({ times: 2, tims: 3 })).toThrow('tims')
    const w = new World(newGame(), buildContent([CORE, pack]))
    handler.run(w.extend<ActionContext>({ self: 'nobody', params: handler.params.parse({ times: 2 }) } as never))
    expect(seen).toEqual([4, null, []])
  })
  test('know how far a number goes, what there is to choose from, and that a span has two ends', () => {
    const { pack } = openScripts([{ layer: 'Mine', scripts: [defineScript({
      name: 'storm', at: 'action', doc: '', params: {
        force: { kind: 'share', doc: '', default: 0.5 }, pause: { kind: 'span', doc: '', from: 1, to: 60, default: [2, 4.5] },
        side: { kind: 'choice', doc: '', options: ['left', 'right'], default: 'left' }, bolts: { kind: 'number', doc: '', from: 1, to: 9, default: 3 },
      },
      run({ params }) { const [least, most]: readonly [number, number] = params.pause; const side: 'left' | 'right' = params.side; return void [least, most, side] },
    })] }])
    const [handler] = pack.handlers!
    if (handler?.type !== 'action') throw new Error('no action')
    expect(handler.params.parse({})).toEqual({ force: 0.5, pause: [2, 4.5], side: 'left', bolts: 3 })
    for (const wrong of [{ force: 1.2 }, { pause: [5, 2] }, { pause: [0, 2] }, { side: 'up' }, { bolts: 10 }]) expect(() => handler.params.parse(wrong), JSON.stringify(wrong)).toThrow()
  })
  test('hear when they have declared something that no control can show', () => {
    const wrong = defineScript({ name: 'wrong', at: 'music', doc: '', params: { side: { kind: 'choice', doc: '' }, most: { kind: 'number', doc: '', from: 1, to: 5, default: 9 } }, run: () => null })
    const { problems } = openScripts([{ layer: 'Mine', scripts: [wrong] }])
    expect(problems.join('\n')).toMatch(/wrong[^]*side/)
    expect(problems.join('\n')).toMatch(/most/)
  })
  test('that frame fights are checked by name and by value', () => {
    const { combat } = openScripts([{ layer: 'Mine', scripts: [defineScript({ name: 'glow', at: 'combat', doc: '', params: { below: { kind: 'share', doc: '', default: 0.5 } }, run: ({ params }) => ({ strength: params.below }) })] }])
    expect(combatFaults('game.yaml', { glow: { below: 0.3 } }, combat)).toEqual([])
    expect(combatFaults('game.yaml', undefined, combat)).toEqual([])
    expect(combatFaults('game.yaml', { glow: { below: 3 }, glwo: {} }, combat)).toEqual([expect.stringContaining('below'), expect.stringContaining('no script "glwo"')])
  })
  test('say of each target why not, or what would be missing, with the same params and the same game around them', () => {
    const { pack } = openScripts([{ layer: 'Mine', scripts: [defineScript({
      name: 'pick', at: 'action', doc: '', params: { most: { kind: 'number', doc: 'So many', default: 3 } },
      refuses: ({ params }, target) => (target.length > params.most ? 'too long' : null),
      lacks: ({ game }, target) => (game.party.present.includes(target) ? null : 'not one of us'),
      run() {},
    })] }])
    const [handler] = pack.handlers!
    if (handler?.type !== 'action') throw new Error('no action')
    const w = new World(newGame(), buildContent([CORE, pack]))
    const ctx = w.extend<ActionContext>({ self: 'nobody', params: handler.params.parse({}) } as never)
    expect([handler.refuses!(ctx, 'ada'), handler.refuses!(ctx, 'agatha'), handler.lacks!(ctx, 'ada')]).toEqual([null, 'too long', 'not one of us'])
  })
  test('may not use what gives another answer every time, or what needs a browser', () => {
    const text = `import { x } from 'react'\n// Math.random() in a remark is fine\nconst a = Math.random()\nconst b = 'https://example.org'\nconst c = Date.now()\nfetch('x')`
    expect(impurities('scripts/a.ts', text)).toHaveLength(4)
    expect(impurities('scripts/a.ts', `import { defineScript } from '@fukuro/game/scripts'\n/* new Date() */ const dated = game.time.day`)).toEqual([])
  })
})
