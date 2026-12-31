// The scripts of a file with their controls, and those of the scene that is being played, where the controls count at once.
import { HANDLERS } from '@fukuro/rules-data'
import { FIGHT_SCRIPTS, MUSIC_SCRIPTS, paramFaults, type MusicSlot, type ParamValue, type ParamValues, type Scene } from '@fukuro/crpg'
import { useMemo } from 'react'
import { giveTo, knowing, usesIn, type Use } from '../controls.ts'
import { code, library, scripts, type Studio } from '../studio.ts'
import { ParamFields } from './params.tsx'

const inWords = (key: string) => key.replaceAll('-', ' ').replace(/^./, (first) => first.toUpperCase())
/** `story`: its own hooks stand before those of the game. */
function knowsIn(studio: Studio, path: string) {
  const hooks = path.startsWith('stories/') ? library.folders[path.split('/')[1]!]?.hooks ?? [] : scripts.hooks
  return knowing({
    shows: code.shows, music: [...studio.game.scripts, ...MUSIC_SCRIPTS], fights: [...code.fights, ...FIGHT_SCRIPTS], lines: code.lines, combat: scripts.combat, nights: scripts.nights,
    hooks, handlers: [...scripts.pack.handlers ?? [], ...HANDLERS], own: scripts.all,
  })
}
export function usesOf(studio: Studio, path: string, text: string): Use[] {
  if (!/\.ya?ml$/.test(path)) return []
  try { return usesIn(text, knowsIn(studio, path)) } catch { return [] }
}
/** Creatures of a scene, by the keys its text gives them. */
const peopleIn = (text: string) => [...new Set([...text.matchAll(/\{\s*key: *["']?([\w-]+)["']?,[^\n]*\b(?:hero|monster|character|creature):|^\s+- key: *["']?([\w-]+)/gm)].map((it) => it[1] ?? it[2]!))].map((value) => ({ value, label: value }))

/** What a text gives, as far as a control can show it. */
const fitting = ({ known, given }: Use): ParamValues => Object.fromEntries(Object.entries(given).filter(([key, value]) => known.params[key] && paramFaults('', { [key]: known.params[key]! }, { [key]: value as ParamValue }).length === 0)) as ParamValues

export function FileScripts({ studio, uses, text, fixed, onText, onLine }: { studio: Studio; uses: readonly Use[]; text: string; fixed: boolean; onText: (text: string) => void; onLine: (line: number) => void }) {
  const people = useMemo(() => peopleIn(text), [text])
  return (
    <div className="h-full overflow-y-auto bg-ground p-4 md:px-8"><div className="mx-auto grid max-w-3xl gap-4">
      {uses.map((use) => {
        const { known, about, line, given } = use
        const now = fitting(use)
        // What a control cannot show stays in the text: a formula in the place of a number, a list, something misspelled.
        const words = Object.entries(given).filter(([key]) => now[key] === undefined)
        const params = Object.fromEntries(Object.entries(known.params).filter(([key]) => given[key] === undefined || now[key] !== undefined))
        const open = (known.rest ?? []).filter((key) => given[key] === undefined)
        return (
          <section key={use.key} className="grid gap-2 rounded-lg border border-line bg-panel p-4">
            <header className="flex flex-wrap items-baseline gap-x-3"><h4 className="text-lg font-bold">{inWords(known.name)}</h4><span className="text-sm text-dim">{about}</span>
              <button type="button" className="ml-auto text-sm text-dim hover:text-jade" title="Show this place in the file" onClick={() => onLine(line)}>line {line}</button></header>
            <p className="text-dim">{known.doc}</p>
            <ParamFields studio={studio} params={params} given={now} people={people} fixed={fixed} onChange={(_, { key, value }) => { const next = giveTo(text, use, key, value); if (next === null) studio.say('This place of the file cannot be changed with a control. Change it in the text.', true); else onText(next) }} />
            {words.length > 0 && <dl className="grid gap-0.5 text-sm">{words.map(([key, value]) => <div key={key} className="flex gap-2"><dt className="text-dim">{inWords(key)}</dt><dd className="min-w-0 break-words font-mono">{typeof value === 'string' ? value : JSON.stringify(value)}</dd></div>)}</dl>}
            {(words.length > 0 || open.length > 0) && <p className="text-sm text-dim">{words.length > 0 ? 'That stands in the text, and is changed there.' : ''} {open.length > 0 ? `It can take more in the text: ${open.join(', ')}.` : ''}</p>}
          </section>
        )
      })}
    </div></div>
  )
}

interface Playing { key: string; name: string; doc: string; about: string; params: Parameters<typeof ParamFields>[0]['params']; given: ParamValues; put: (scene: Scene, given: Record<string, ParamValue>) => boolean }
/** Shows and music of a scene that want to know something. They read it anew all the time. */
function playingIn(studio: Studio, scene: Scene): Playing[] {
  const music = [...studio.game.scripts, ...MUSIC_SCRIPTS]
  const SLOTS: [MusicSlot, string][] = [['calm', 'music while nobody fights'], ['fight', 'music in a fight'], ['around', 'sound of the place']]
  const slots = (from: Scene['music'], where: string, of: (scene: Scene) => Scene['music']): Playing[] => SLOTS.flatMap(([slot, about]) => {
    const choice = from?.[slot]
    const script = typeof choice === 'object' ? music.find((it) => it.name === choice.script) : undefined
    if (!script || typeof choice !== 'object') return []
    return [{ key: `${where} ${slot}`, name: script.name, doc: script.doc, about: [about, where].filter(Boolean).join(', '), params: script.params, given: choice.params, put(it, params) {
      const there = of(it)
      const now = there?.[slot]
      if (!there || typeof now !== 'object' || now.script !== script.name) return false
      there[slot] = { ...now, params }
      return true
    } }]
  })
  return [
    ...scene.shows.flatMap(({ show: name, with: given, during, area }, i): Playing[] => {
      const show = code.shows.find((it) => it.name === name)
      return show?.params ? [{ key: `show ${i}`, name, doc: show.doc, about: [during ? { calm: 'while nobody fights', fight: 'in a fight', talk: 'while people talk' }[during] : area ? '' : 'always', scene['music-areas'].find((it) => it.key === area)?.name ?? area].filter(Boolean).join(', '), params: show.params, given, put(it, params) {
        if (it.shows[i]?.show !== name) return false
        it.shows[i]!.with = params
        return true
      } }] : []
    }),
    ...slots(scene.music, '', (it) => it.music),
    ...scene['music-areas'].flatMap((area) => slots(area.music, area.name ?? inWords(area.key), (it) => it['music-areas'].find((other) => other.key === area.key)?.music)),
  ].filter((it) => Object.keys(it.params ?? {}).length > 0)
}
export function SceneScripts({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const scene = studio.played
  if (!scene) return null
  const all = playingIn(studio, scene)
  const people = scene.creatures.map((it) => ({ value: it.key, label: it.name ?? it.key }))
  return (
    <section aria-label="Scripts of this scene" className="panel no-keys absolute left-2 top-16 z-10 grid max-h-[calc(100%-72px)] w-[min(400px,calc(100vw-16px))] content-start gap-3 overflow-y-auto p-3">
      <div className="flex items-center gap-2"><h2 className="title flex-1 text-2xl">Scripts</h2><button className="btn" onClick={onClose}>Close</button></div>
      <p className="text-sm text-dim">{all.length === 0 ? 'No show and no music script of this scene has anything to set.'
        : studio.tunesFile ? 'What you change counts at once, and in the scene you are editing. Go back to Edit to save it.' : 'What you change counts at once, but only in this game: another scene is open in the editor.'}</p>
      {all.map(({ key, name, doc, about, params, given, put }) => (
        <div key={key} className="grid gap-1.5 border-t border-line pt-2">
          <div className="flex flex-wrap items-baseline gap-x-2"><b>{inWords(name)}</b><span className="text-sm text-dim">{about}</span></div>
          <p className="text-sm text-dim">{doc}</p>
          <ParamFields studio={studio} params={params} given={given} people={people} onChange={(now) => studio.tune((it) => put(it, now))} />
        </div>
      ))}
    </section>
  )
}
