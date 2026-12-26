import { describe, expect, it } from 'vitest'
import { Recorder, reportText, type Store } from '../src/index.ts'

function shelf(): Store & { all: Map<string, string> } {
  const all = new Map<string, string>()
  return { all, get: (key) => all.get(key) ?? null, set: (key, text) => void all.set(key, text), drop: (key) => void all.delete(key), keys: () => [...all.keys()] }
}
/** A page of the browser: several can share one shelf. */
function page(store: Store, id: string, more: Partial<ConstructorParameters<typeof Recorder>[0]> = {}) {
  const clock = { ms: 1000 }
  const recorder = new Recorder({ store, id, now: () => clock.ms, date: () => new Date(Date.UTC(2026, 11, 26, 20, 0, 0, clock.ms)), about: () => ({ scene: 'The Dry Cellar' }), ...more })
  return { recorder, clock }
}
const broken = () => { throw new Error('No such square') }

describe('errors', () => {
  it('notes an exception in a part of a frame and lets the rest go on', () => {
    const { recorder } = page(shelf(), 'a')
    const done: string[] = []
    recorder.run('walk', broken)
    recorder.run('draw', () => done.push('draw'))
    expect(done).toEqual(['draw'])
    expect(recorder.reports).toHaveLength(1)
    expect(recorder.reports[0]).toMatchObject({ kind: 'error', step: 'walk', text: 'No such square', times: 1, about: { scene: 'The Dry Cellar' } })
    expect(recorder.reports[0]!.stack).toContain('recorder.test.ts')
  })
  it('follows work whose errors belong to somebody else', () => {
    const store = shelf()
    const { recorder } = page(store, 'a')
    recorder.begin([])
    expect(recorder.during('rules', () => store.get('fukuro.alive.a.step'))).toBe('rules')
    expect(store.get('fukuro.alive.a.step')).toBe('idle')
    expect(() => recorder.during('rules', broken)).toThrow('No such square')
    expect(recorder.reports).toEqual([])
    expect(store.get('fukuro.alive.a.step')).toBe('idle')
  })
  it('counts the same error instead of noting it sixty times a second', () => {
    const { recorder } = page(shelf(), 'a')
    for (let i = 0; i < 60; i++) recorder.run('walk', broken)
    expect(recorder.reports.map((r) => r.times)).toEqual([60])
  })
  it('tells listeners of a new report once', () => {
    const { recorder } = page(shelf(), 'a')
    const heard: string[] = []
    recorder.heard = (report) => heard.push(report.text)
    for (let i = 0; i < 3; i++) recorder.run('walk', broken)
    expect(heard).toEqual(['No such square'])
  })
  it('takes whatever was thrown, and a game that cannot describe itself', () => {
    const { recorder } = page(shelf(), 'a', { about: broken as never })
    recorder.error('just words')
    expect(recorder.reports[0]).toMatchObject({ text: 'just words', about: { problem: 'No such square' } })
  })
  it('keeps the newest reports over a reload, twenty at most', () => {
    const store = shelf()
    const { recorder } = page(store, 'a')
    for (let i = 0; i < 25; i++) recorder.error(new Error(`Number ${i}`))
    const { recorder: later } = page(store, 'b')
    expect(later.reports).toHaveLength(20)
    expect(later.reports[0]!.text).toBe('Number 24')
    later.clear()
    expect(page(store, 'c').recorder.reports).toEqual([])
  })
  it('works where nothing can be kept', () => {
    const refuse = () => { throw new Error('denied') }
    const { recorder } = page({ get: refuse, set: refuse, drop: refuse, keys: refuse }, 'a')
    recorder.begin([])
    recorder.run('walk', broken)
    recorder.beat()
    expect(recorder.reports).toHaveLength(1)
  })
  it('reads past reports that are damaged', () => {
    const store = shelf()
    store.set('fukuro.reports', '[{"kind":"error"},7,null]')
    expect(page(store, 'a').recorder.reports).toEqual([])
  })
})

describe('a page that ended badly', () => {
  it('says in which part it hung', () => {
    const store = shelf()
    const { recorder } = page(store, 'a')
    recorder.begin([])
    recorder.crumb('Order: attack')
    recorder.beat()
    // An endless loop: the step begins and nothing comes after it.
    recorder.run('draw', () => {
      const { recorder: next } = page(store, 'b')
      next.begin([])
      expect(next.reports[0]).toMatchObject({ kind: 'hang', step: 'draw', about: { scene: 'The Dry Cellar' } })
      expect(next.reports[0]!.crumbs.at(-1)).toContain('Order: attack')
    })
  })
  it('says that it vanished between two pictures', () => {
    const store = shelf()
    const { recorder } = page(store, 'a')
    recorder.begin([])
    recorder.run('draw', () => {})
    const { recorder: next } = page(store, 'b')
    next.begin([])
    expect(next.reports[0]).toMatchObject({ kind: 'gone' })
  })
  it.each(['closed', 'away'] as const)('finds nothing wrong with a page that was %s', (how) => {
    const store = shelf()
    const { recorder } = page(store, 'a')
    recorder.begin([])
    recorder.run('draw', () => {})
    recorder.leave(how)
    // Whatever runs in a hidden page must not make it look alive.
    recorder.run('tick', () => {})
    recorder.beat()
    const { recorder: next } = page(store, 'b')
    next.begin([])
    expect(next.reports).toEqual([])
  })
  it('watches again when the page comes back', () => {
    const store = shelf()
    const { recorder } = page(store, 'a')
    recorder.begin([])
    recorder.leave('away')
    recorder.back()
    const { recorder: next } = page(store, 'b')
    next.begin([])
    expect(next.reports).toHaveLength(1)
  })
  it('leaves other open pages alone, and reports each dead one once', () => {
    const store = shelf()
    page(store, 'a').recorder.begin([])
    const { recorder: second } = page(store, 'b')
    second.begin(['a'])
    expect(second.reports).toEqual([])
    page(store, 'c').recorder.begin(['b'])
    const { recorder: last } = page(store, 'd')
    last.begin(['b', 'c'])
    expect(last.reports).toHaveLength(1)
  })
})

describe('the way there', () => {
  it('remembers the last things that happened, with their time', () => {
    const { recorder, clock } = page(shelf(), 'a')
    for (let i = 0; i < 50; i++) recorder.crumb(`Order ${i}`)
    clock.ms = 61_000
    recorder.crumb('Order: move')
    recorder.error(new Error('x'))
    const { crumbs } = recorder.reports[0]!
    expect(crumbs).toHaveLength(30)
    expect(crumbs.at(-1)).toBe('20:01:01 Order: move')
  })
  it('notes a stall as such a thing, and with the part that took so long', () => {
    const { recorder, clock } = page(shelf(), 'a')
    recorder.begin([])
    recorder.beat()
    recorder.run('draw', () => { clock.ms += 4200 })
    recorder.beat()
    recorder.error(new Error('x'))
    expect(recorder.reports[0]!.crumbs.join()).toContain('Stood still for 4.2 s, 4.2 s of it in "draw"')
  })
  it('takes time in the background for no stall', () => {
    const { recorder, clock } = page(shelf(), 'a')
    recorder.begin([])
    recorder.beat()
    recorder.leave('away')
    clock.ms += 60_000
    recorder.back()
    recorder.beat()
    recorder.error(new Error('x'))
    expect(recorder.reports[0]!.crumbs.join()).not.toContain('Stood still')
  })
})

describe('the text to copy', () => {
  it('says everything somebody needs who was not there', () => {
    const { recorder } = page(shelf(), 'a')
    recorder.crumb('Order: move')
    recorder.run('walk', broken)
    recorder.run('walk', broken)
    const text = reportText(recorder.reports[0]!)
    for (const part of ['# Error: No such square', 'in "walk"', '2 times', 'The Dry Cellar', 'Order: move', 'recorder.test.ts']) expect(text).toContain(part)
    expect(text).not.toContain('undefined')
  })
  it('takes the saved game along if asked to', () => {
    const { recorder } = page(shelf(), 'a', { game: () => '{"format":"save"}' })
    recorder.error(new Error('x'))
    const [report] = recorder.reports
    expect(recorder.gameOf(report!)).toBe('{"format":"save"}')
    expect(reportText(report!)).not.toContain('"format"')
    expect(reportText(report!, recorder.gameOf(report!))).toContain('{"format":"save"}')
  })
  it('keeps the game of the newest report only, also over a reload', () => {
    const store = shelf()
    let round = 0
    const { recorder } = page(store, 'a', { game: () => `round ${++round}` })
    recorder.error(new Error('x'))
    recorder.error(new Error('y'))
    const { recorder: next } = page(store, 'b')
    expect(next.reports.map((r) => next.gameOf(r))).toEqual(['round 2', null])
  })
  it('has no code fence that a message could close', () => {
    const { recorder } = page(shelf(), 'a')
    recorder.error(new Error('a\n```\nb'))
    const text = reportText(recorder.reports[0]!)
    expect(text.match(/^````$/gm)).toHaveLength(2)
    expect(text.split('\n')[0]).toBe('# Error: a')
  })
})
