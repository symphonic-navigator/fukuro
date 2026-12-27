// The player makes a hero. The first scene of the game is the background, and the hero already stands in it. All thinking is done in game/making.ts.
import { heroVoices, takesOf } from '@fukuro/assets-heroes'
import { looksOf, look, ABILITIES, ABILITY_NAMES, picksOf, PRONOUNS } from '@fukuro/rules'
import { Portrait } from '@fukuro/ui'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { BEARD_STYLES, CLOTHS, FIGURES, HAIRS, HIGHEST, LONGEST_NAME, LOWEST, POINTS, SKINS, STYLES, type Making } from '../game/making.ts'
import { faceOf } from '../game/symbols.ts'
import { playFile } from '../sound.ts'
import { content, type Studio } from '../studio.ts'
import { PadBar } from './PadBar.tsx'
import { Pick, signed } from './parts.tsx'
import { PortraitWindow } from './PortraitWindow.tsx'
import './making.css'

const PAGES = [{ id: 'who', name: 'Hero' }, { id: 'looks', name: 'Looks' }, { id: 'scores', name: 'Abilities' }] as const
const WORDS = { she: 'she, her', he: 'he, him', they: 'they, them' }
const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
const modifier = (score: number) => Math.floor((score - 10) / 2)

export function MakeHero({ studio, making }: { studio: Studio; making: Making }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState<(typeof PAGES)[number]['id']>('who')
  useEffect(() => { if (dialog.current!.open) return; dialog.current!.showModal(); dialog.current!.querySelector<HTMLElement>('[role=tab]')!.focus() }, [])
  // The hero stands in the middle of what the panel leaves free.
  useEffect(() => {
    const cover = () => {
      const { width, height } = panel.current!.getBoundingClientRect()
      if (innerWidth > innerHeight) studio.cover(0, width, 0, 0)
      else studio.cover(0, 0, 0, height)
    }
    cover()
    const watch = new ResizeObserver(cover)
    watch.observe(panel.current!)
    addEventListener('resize', cover)
    return () => { watch.disconnect(); removeEventListener('resize', cover) }
  }, [studio])
  const go = (to: typeof page) => { setPage(to); making.lookAt(to === 'looks' ? 'face' : 'body') }
  const drag = (event: PointerEvent<HTMLDivElement>) => { if (event.buttons) studio.turnHero(event.movementX * 0.01) }
  const keys = (event: KeyboardEvent) => {
    const on = event.target as HTMLElement
    if (on.closest('input, select, textarea, dialog dialog')) return
    if (event.key === ',' || event.key === '.') studio.turnHero(event.key === ',' ? -0.25 : 0.25)
  }
  const { wrong } = making
  return (
    <dialog ref={dialog} className="making" aria-label="Your hero" data-page="hero" onKeyDown={keys}
      onCancel={(event) => { if (event.target !== dialog.current) return; event.preventDefault(); making.cancel() }}
      onClose={(event) => { if (event.target === dialog.current && dialog.current?.isConnected) dialog.current.showModal() }}>
      <div className="making-view" onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={drag}>
        <div className="making-tools" onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" className="btn" aria-label="Turn left" title="Turn left (,)" onClick={() => studio.turnHero(-0.5)}>↶</button>
          <button type="button" className="btn" aria-pressed={making.near === 'face'} onClick={() => making.lookAt(making.near === 'face' ? 'body' : 'face')}>{making.near === 'face' ? 'Whole figure' : 'Face'}</button>
          <button type="button" className="btn" aria-label="Turn right" title="Turn right (.)" onClick={() => studio.turnHero(0.5)}>↷</button>
        </div>
      </div>
      <div ref={panel} className="making-panel panel">
        <header>
          <h2 className="title">Your hero</h2>
          <div role="tablist" className="making-tabs">{PAGES.map((it) => <button key={it.id} type="button" role="tab" className="btn" aria-selected={page === it.id} aria-pressed={page === it.id} onClick={() => go(it.id)}>{it.name}</button>)}</div>
        </header>
        <div className="making-body" key={page}>
          {page === 'who' ? <Who studio={studio} making={making} /> : page === 'looks' ? <LooksPage making={making} studio={studio} /> : <Scores making={making} />}
        </div>
        <footer>
          {wrong && <p role="status">{wrong}</p>}
          <button type="button" className="btn" onClick={() => making.cancel()}>Back</button>
          <button type="button" className="btn btn-main" disabled={wrong !== null} onClick={() => making.begin()}>Begin</button>
          <PadBar studio={studio} />
        </footer>
      </div>
    </dialog>
  )
}
function Part({ title, more, children }: { title: string; more?: ReactNode; children: ReactNode }) {
  return <section><h3>{title}{more && <span>{more}</span>}</h3>{children}</section>
}

function Who({ studio, making }: { studio: Studio; making: Making }) {
  const { choice, kinds, now } = making
  const [painting, setPainting] = useState(false)
  const { state, ids } = making.prepared
  const id = ids[making.key]!
  const face = look(state, content, (w) => faceOf(w, id))
  const entry = making.scene.creatures.find((c) => c.key === making.key)!
  const voices = heroVoices()
  return (
    <>
      <div className="making-name">
        <button type="button" className="making-portrait" onClick={() => setPainting(true)} title={choice.portrait ? 'Change the portrait' : 'Give a portrait'}>
          <Portrait face={face} picture={choice.portrait ? studio.pictureFrom(choice.portrait, 1, false, looksOf(state.creatures[id]!, content.leanings)) : undefined} name="" />
          <span>Portrait</span>
        </button>
        <div>
          <label>Name<input className="field title" value={choice.name} maxLength={LONGEST_NAME} autoComplete="off" spellCheck={false} onChange={(event) => making.set({ name: event.target.value })} /></label>
          <div className="making-row" role="group" aria-label="Figure">{FIGURES.map((it) => <button key={it.id} type="button" className="btn" aria-pressed={choice.looks.figure === it.id} onClick={() => making.figure(it.id)}>{it.name}</button>)}</div>
          <Pick label="Others say" value={choice.pronoun} options={PRONOUNS.map((it) => ({ value: it, label: `Others say ${WORDS[it]}` }))} onPick={(it) => making.set({ pronoun: it as 'she' })} />
        </div>
      </div>
      {painting && (
        <PortraitWindow studio={studio} name={entry.hero!.name} kin={`${content.ancestry(entry.hero!.ancestry).name} ${now.name}`} face={face} portrait={choice.portrait} character={entry}
          onDone={(portrait) => { making.set({ portrait }); setPainting(false) }} onClose={() => setPainting(false)} />
      )}
      <Part title="Class">
        <div className="making-kinds">
          {kinds.map((kind) => (
            <button key={kind.id} type="button" aria-pressed={kind === now} onClick={() => making.kind(kind.id)}>
              <b>{kind.name}</b><span>{kind.line}</span>
              {kind === now && <ul>{kind.can.map((it) => <li key={it}>{it}</li>)}</ul>}
            </button>
          ))}
        </div>
      </Part>
      {voices.length > 0 && (
        <Part title="Voice">
          <div className="making-row">{voices.map((voice) => (
            <button key={voice} type="button" className="btn" aria-pressed={choice.looks.voice === voice} onClick={() => {
              making.look({ voice })
              const take = takesOf(voice, 'start')[0] ?? takesOf(voice, 'strike')[0]
              if (take && studio.settings.volume > 0) playFile(take, studio.settings.volume)
            }}>{capital(voice.slice('hero-'.length))}</button>
          ))}</div>
        </Part>
      )}
    </>
  )
}

function LooksPage({ making }: { studio: Studio; making: Making }) {
  const { looks } = making.choice
  return (
    <>
      <Part title="Hair"><div className="making-row">{STYLES.map((it) => <button key={it.id} type="button" className="btn" aria-pressed={looks.style === it.id} onClick={() => making.look({ style: it.id })}>{it.name}</button>)}</div></Part>
      <Colors title="Hair color" colors={HAIRS} value={looks.hair} onPick={(hair) => making.look({ hair })} />
      {looks.figure === 'figure.man' && <Part title="Beard"><div className="making-row">{BEARD_STYLES.map((it) => <button key={it.id} type="button" className="btn" aria-pressed={looks.beard === it.id} onClick={() => making.look({ beard: it.id })}>{it.name}</button>)}</div></Part>}
      <Colors title="Skin" colors={SKINS} value={looks.skin} onPick={(skin) => making.look({ skin })} />
      <Colors title="Clothes" colors={CLOTHS} value={looks.cloth} onPick={(cloth) => { making.lookAt('body'); making.look({ cloth }) }} />
      <button type="button" className="btn justify-self-start" onClick={() => making.surprise(Math.random)}>Surprise me</button>
    </>
  )
}
/** Swatches, and one more for a color of one's own. */
function Colors({ title, colors, value, onPick }: { title: string; colors: readonly string[]; value: string; onPick: (color: string) => void }) {
  const own = !colors.includes(value)
  return (
    <Part title={title}>
      <div className="making-colors">
        {colors.map((color, i) => <button key={color} type="button" style={{ background: color }} aria-pressed={value === color} aria-label={`${title} ${i + 1}`} onClick={() => onPick(color)} />)}
        <label data-on={own || undefined} title="A color of your own" style={own ? { background: value } : undefined}><input type="color" value={value} aria-label={`${title}: a color of your own`} onChange={(event) => onPick(event.target.value)} />{!own && '+'}</label>
      </div>
    </Part>
  )
}

function Scores({ making }: { making: Making }) {
  const { choice, left, now, free, made } = making
  const usual = ABILITIES.every((a) => choice.scores[a] === now.scores[a]) && choice.freeScore === now.freeScore
  const picks = picksOf(content, made.spec)
  const names = (ids: string[]) => ids.map((id) => content.action(id).name)
  const spells = Object.values(made.spec.spells ?? {}).flatMap((book) => names([...new Set([...(book.known ?? []), ...(book.prepared ?? []).map((p) => p.spell)])]))
  return (
    <>
      <p className="making-hint">These scores suit a {now.name.toLowerCase()}. You can leave them as they are.</p>
      <Part title="Ability scores" more={<b data-none={left === 0 || undefined}>{left} of {POINTS} points left</b>}>
        <ul className="making-scores">
          {ABILITIES.map((ability) => (
            <li key={ability}>
              <span>{capital(ABILITY_NAMES[ability])}</span>
              <button type="button" aria-label={`Less ${ABILITY_NAMES[ability]}`} disabled={!making.canStep(ability, -1)} onClick={() => making.step(ability, -1)}>−</button>
              <b>{making.total(ability)}</b>
              <button type="button" aria-label={`More ${ABILITY_NAMES[ability]}`} disabled={!making.canStep(ability, 1)} onClick={() => making.step(ability, 1)}>+</button>
              <em>{signed(modifier(making.total(ability)))}</em>
              {free && <button type="button" className="making-free" aria-pressed={choice.freeScore === ability} title="Your people are good at one thing of your choice: this score is 2 higher" onClick={() => making.set({ freeScore: ability })}>+2</button>}
            </li>
          ))}
        </ul>
        <p className="making-hint">Bought from {LOWEST} to {HIGHEST}. High scores cost more.{free && ' One score of your choice is 2 higher.'}</p>
        {!usual && <button type="button" className="btn justify-self-start" onClick={() => making.usual()}>Back to the usual scores</button>}
      </Part>
      <Part title="Knows from the start"><p>{picks.join(', ')}.</p>{spells.length > 0 && <p>Spells: {spells.join(', ')}.</p>}</Part>
    </>
  )
}
