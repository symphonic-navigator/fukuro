// What the page of the quality shows and does.
import type { Pages, QualityLine } from '@fukuro/game'
import { LEAST_CALM, LEVELS, optionAt, SPEND_LINES, spendOf } from '@fukuro/render'
import { QUALITIES, qualityName } from '../game/quality.ts'
import { LIMITS, type Settings } from '../settings.ts'
import type { Studio } from '../studio.ts'

/** Pictures a second while the page is open, counted anew after every change. Null: not yet. */
let pace: number | null = null
export function watchPace(studio: Studio): () => void {
  const now = () => ({ frames: studio.stage?.frames ?? 0, at: performance.now(), with: with_() })
  const with_ = () => JSON.stringify([studio.drawnWith, studio.settings.upscale, studio.settings.steady, studio.settings.limit])
  pace = null
  let last = now()
  const timer = setInterval(() => {
    const next = now()
    // Right after a change things are built anew, and that is not what it costs.
    pace = next.with === last.with && next.frames > last.frames ? ((next.frames - last.frames) * 1000) / (next.at - last.at) : null
    last = next
    studio.tell()
  }, 1000)
  return () => clearInterval(timer)
}

/** What counts at every level. They are settings of their own, and turning them makes no quality of one's own. */
const flag = (key: 'upscale' | 'steady' | 'calm' | 'showPace', name: string, text: string) => ({
  id: `always.${key}`, name, text, at: (s: Settings) => Number(s[key]), options: ['No', 'Yes'], set: (i: number): Partial<Settings> => ({ [key]: i === 1 }),
})
/** From the cheapest to the dearest, like all lines. */
const PACES = [...LIMITS].reverse()
const ALWAYS = [
  flag('upscale', 'Upscale with FSR', 'Draws fewer pixels and enlarges them with sharp edges. Much faster.'),
  flag('steady', 'Steady edges', 'Several pictures add up to one. Grass, ropes and hair stop flickering and get finer. New, and still being tried out.'),
  { id: 'always.limit', name: 'Pictures per second', text: 'Fewer keep a laptop quiet and a battery full.', at: (s: Settings) => Math.max(0, PACES.findIndex((it) => Number(it.value) === s.limit)), options: PACES.map((it) => it.label), set: (i: number): Partial<Settings> => ({ limit: Number(PACES[i]!.value) }) },
  flag('calm', 'Half as many behind windows', `While a window or a conversation is open, but at least ${LEAST_CALM}. The interface answers faster. Not here, so that the numbers are true.`),
  flag('showPace', 'Show pictures per second', 'In the corner, while you play.'),
]

export function qualitySheet(studio: Studio): Pages['quality'] {
  const { settings, stage } = studio
  const page = studio.tuning!
  const { at, own, shown, current } = page
  const [spend, before] = [spendOf(shown), LEVELS[shown.from]]
  const lines = SPEND_LINES.filter((it) => it.counts?.(spend, settings.upscale) ?? true).map((it): QualityLine & { group: string } => {
    const [i, was] = [optionAt(it, spend[it.id]), optionAt(it, before[it.id])]
    return { group: it.group, id: it.id, name: it.name, value: it.options[i]!.name, text: it.text, tag: i === was ? null : i < was ? 'less' : 'more', was: i === was ? null : it.options[was]!.name, least: i === 0, most: i === it.options.length - 1 }
  })
  const always = ALWAYS.map((it): QualityLine => { const i = it.at(settings); return { id: it.id, name: it.name, value: it.options[i]!, text: it.text, tag: null, was: null, least: i === 0, most: i === it.options.length - 1 } })
  const note = (id: string, usual: string) => (settings.quality !== id ? usual : id === 'auto' ? `In use, now ${qualityName(studio.quality)}` : 'In use')
  const now = QUALITIES.find((it) => it.id === at)
  return {
    data: {
      qualities: [
        ...QUALITIES.map(({ id, name, note: usual }) => ({ id, name, note: note(id, usual), on: at === id, own: false })),
        { id: 'own', name: qualityName('own'), note: note('own', own ? `From ${qualityName(own.from)}` : 'Change anything'), on: at === 'own', own: true },
      ],
      text: now?.text ?? '', current, from: at === 'own' ? qualityName(shown.from) : null,
      groups: [...[...new Set(lines.map((it) => it.group))].map((name) => ({ name, rows: lines.filter((it) => it.group === name) })), { name: 'At every level', rows: always }],
      now: stage && { pace, pixels: `${stage.drawn.width} × ${stage.drawn.height}`, effort: stage.effort, backend: stage.backend },
    },
    orders: {
      look: (id) => page.look(id), undo: (id) => page.undo(id), undoAll: () => page.undoAll(), take: () => page.take(), leave: () => page.leave(),
      turn(id, by) {
        const it = ALWAYS.find((line) => line.id === id)
        if (!it) return page.turn(id, by)
        const next = it.at(settings) + by
        if (it.options[next] !== undefined) studio.set(it.set(next))
      },
    },
  }
}
