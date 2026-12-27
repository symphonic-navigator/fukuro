// The fight on the screen: order of turns, log, questions, dock and pages.
import { currentActor, SLOTS } from '@fukuro/rules'
import { sideName, type LogLine } from '@fukuro/crpg'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Hint } from '../game/commander.ts'
import type { Studio } from '../studio.ts'
import { Dock } from './Dock.tsx'
import { HeroWindow } from './HeroWindow.tsx'
import { HeldItem } from './item.tsx'
import { describeItem } from './items.ts'
import { PadBar } from './PadBar.tsx'
import { Numbers } from './Numbers.tsx'
import { Parts, Pick, signed } from './parts.tsx'
import { ScorePaper } from './ScorePaper.tsx'
import { Strip } from './Strip.tsx'
import { CoatedDie, DiceTray } from './Dice.tsx'
import { Die, toUi, uiHeight, uiWidth } from '@fukuro/ui'
import { FightWheel } from './FightWheel.tsx'
import { Journal } from './Journal.tsx'
import { Aims, FightMarks } from './Directed.tsx'
import { NewsList, TaleEnding } from './Roam.tsx'

export function Play({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const { session } = commander
  const { shown, question, log, busy, notice } = session.snapshot
  const { side } = studio
  const desk = studio.desk!
  const setSide = studio.showSide.bind(studio)
  const encounter = shown.encounter!
  const over = encounter.winner !== null && !busy
  const { inspected } = studio
  const writing = session.score.open
  useEffect(() => {
    const cover = () => studio.cover(0, side && uiWidth() >= 900 ? 376 : 0, writing ? 124 + 42 * session.score.voices.length : uiHeight() <= 500 ? 56 : studio.leave ? 76 : 130, writing ? 120 : uiHeight() <= 500 ? 110 : uiHeight() <= 820 ? 190 : 230)
    cover()
    // The paper takes room at the top; whoever acts comes out from under it.
    if (writing && commander.actor) studio.stage?.focus(commander.actor)
    addEventListener('resize', cover)
    return () => removeEventListener('resize', cover)
  }, [side, studio, writing, session])
  return (
    <>
      {session.score.open && !session.score.playing && <div className="score-dream" aria-hidden />}
      {session.score.open ? <ScorePaper studio={studio} /> : <Strip studio={studio} />}
      <aside className={`side-panel panel absolute bottom-60 right-2 top-36 flex w-[min(360px,calc(100vw-16px))] flex-col p-2 ${side === null ? 'hidden' : ''}`}>
        <div className="mb-2 flex gap-2" role="tablist">
          <button role="tab" className="btn flex-1" aria-selected={side === 'log'} onClick={() => setSide('log')}>Combat log</button>
          <button role="tab" className="btn flex-1" aria-selected={side === 'numbers'} onClick={() => setSide('numbers')}>Creature</button>
          <button className="btn px-3" aria-label="Close" onClick={() => setSide(null)}>×</button>
        </div>
        {side === 'log' ? <Log lines={log} /> : <Someone studio={studio} id={(inspected && shown.creatures[inspected] ? inspected : null) ?? currentActor(encounter)} />}
      </aside>
      {side === null && <button className={`side-button btn absolute right-2 top-36 ${session.score.open ? 'max-sm:hidden' : ''}`} onClick={() => setSide('log')}>Combat log</button>}
      {desk.page && !over && <HeroWindow studio={studio} />}
      <HeldItem desk={desk} />
      {studio.tale && <NewsList tale={studio.tale} />}
      {studio.tale && !over && <FightMarks studio={studio} tale={studio.tale} />}
      {!over && <Aims studio={studio} />}
      {studio.tale?.journalOpen && <Journal tale={studio.tale} />}
      <PointerHint studio={studio} hint={commander.hint(studio.stepping)} />
      <DiceTray studio={studio} />
      <FightWheel studio={studio} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 grid grid-cols-[minmax(0,1fr)] justify-items-center gap-1.5 p-1.5">
        {notice && <button role="status" className="panel pointer-events-auto border-blood px-4 py-1.5" onClick={() => session.dismiss()}>{notice}</button>}
        {question && (
          <div role="alertdialog" aria-label="Question" className="panel pointer-events-auto grid max-w-xl gap-2 border-jade p-4">
            <div className="flex items-center gap-4">{typeof question.about['natural'] === 'number' && <Die value={question.about['natural']} size={84} />}<p className="text-lg font-bold">{question.prompt}</p></div>
            {typeof question.about['chance'] === 'number' && <p className="text-dim">{question.about['chance']}% to hit</p>}
            <div className="flex flex-wrap gap-2">
              {question.options.map((o) => <button key={o.id} className={`btn ${o.id === 'yes' ? 'btn-main' : ''}`} onClick={() => void session.reply(o.id)}>{o.label}</button>)}
              {question.options.some((o) => o.id === 'yes') && <><button className="btn" onClick={() => void session.reply('yes', true)}>Always</button><button className="btn" onClick={() => void session.reply('no', true)}>Never</button></>}
            </div>
          </div>
        )}
        {over ? (studio.tale ? <TaleEnding tale={studio.tale} /> : <Ending studio={studio} />) : <Dock studio={studio} />}
        <PadBar studio={studio} />
      </div>
    </>
  )
}

const TONES: Record<LogLine['tone'], string> = { turn: 'title mt-3 border-b border-line pb-1 text-xl', good: 'text-jade', bad: 'text-[#ff9d8c]', plain: '', quiet: 'text-dim' }
function Log({ lines }: { lines: LogLine[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  useEffect(() => { if (stick.current && ref.current) ref.current.scrollTop = ref.current.scrollHeight }, [lines])
  return (
    <div ref={ref} role="log" className="min-h-0 flex-1 overflow-y-auto pr-1 text-[15px]" onScroll={(e) => { const it = e.currentTarget; stick.current = it.scrollHeight - it.scrollTop - it.clientHeight < 40 }}>
      {lines.slice(-250).map((line) => (line.details.length === 0
        ? <p key={line.seq} className={`px-1 py-0.5 ${TONES[line.tone]}`}>{line.text}</p>
        : (
          <details key={line.seq} className="rounded px-1 py-0.5 open:bg-ground/70">
            <summary className={`${TONES[line.tone]} underline decoration-line decoration-dotted underline-offset-4 hover:decoration-bone`}>{line.text}</summary>
            <div className="grid gap-2 p-1.5">{line.details.map((d, i) => <div key={i}><b>{d.title}</b>{d.note && <p className="text-dim">{d.note}</p>}<Parts parts={d.parts} /></div>)}</div>
          </details>
        )))}
    </div>
  )
}

export function Someone({ studio, id }: { studio: Studio; id: string | null }) {
  const session = studio.session!
  const { shown } = session.snapshot
  if (!id || !shown.creatures[id]) return null
  const creature = shown.creatures[id]
  const items = Object.values(shown.items).filter((i) => i.where.at === 'worn' && i.where.creature === id)
  return (
    <div className="grid min-h-0 content-start gap-2 overflow-y-auto pr-1">
      <h2 className="title text-3xl">{creature.name}</h2>
      <div className="flex gap-1" role="group" aria-label="Played by">
        {(['player', 'ai'] as const).map((c) => <button key={c} className="btn flex-1" aria-pressed={creature.controller === c} onClick={() => session.setController(id, c)}>{c === 'ai' ? 'Computer plays' : 'I play'}</button>)}
      </div>
      <label className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-2"><span>Attacks of opportunity</span>
        <Pick label="Attacks of opportunity" value={creature.policies['opportunity'] ?? ''} empty="Ask me" onPick={(v) => session.setPolicy(id, 'opportunity', v || null)} options={[{ value: 'yes', label: 'Always' }, { value: 'no', label: 'Never' }]} /></label>
      <p className="text-dim">{SLOTS.flatMap((slot) => items.filter((i) => i.where.at === 'worn' && i.where.slot === slot)).map((i) => describeItem({ item: i.base, ...(i.name ? { name: i.name } : {}), enhancement: i.enhancement, masterwork: i.masterwork, properties: i.properties })).join(', ')}</p>
      <Numbers state={shown} id={id} />
    </div>
  )
}

/** Follows the mouse; on touch screens it stands above the actions. */
export function PointerHint({ studio, hint }: { studio: Studio; hint: Hint | null }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef({ x: 0, y: 0 })
  const place = () => {
    const it = ref.current
    if (!it) return
    const [w, h, x, y] = [it.offsetWidth, it.offsetHeight, toUi(last.current.x), toUi(last.current.y)]
    it.style.transform = `translate(${Math.max(4, Math.min(uiWidth() - w - 8, x + 20))}px, ${Math.max(4, y + h + 30 > uiHeight() ? y - h - 14 : y + 20)}px)`
  }
  useEffect(() => {
    const move = (event: PointerEvent) => {
      last.current = { x: event.clientX, y: event.clientY }
      place()
    }
    addEventListener('pointermove', move)
    addEventListener('pointerdown', move)
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerdown', move) }
  }, [])
  // The place a controller points at moves with the camera too.
  const { active } = studio.pad
  useEffect(() => {
    if (!active) return
    let frame = requestAnimationFrame(function track() {
      if (studio.pad.at) (last.current = studio.pad.at, place())
      frame = requestAnimationFrame(track)
    })
    return () => cancelAnimationFrame(frame)
  }, [active, studio])
  // Other words have another size.
  useLayoutEffect(place)
  return (
    <div ref={ref} className={`panel pointer-events-none absolute left-0 top-0 z-10 w-max max-w-72 px-3 py-2 ${hint ? '' : 'invisible'}`}>
      {hint && (
        <>
          <p className="flex items-baseline justify-between gap-4 font-bold">{hint.title}{hint.chance !== undefined && <span className="title text-3xl text-jade">{hint.chance}%</span>}</p>
          {hint.problem && <p className="text-blood">{hint.problem}</p>}
          {hint.lines.map((line, i) => <p key={i} className="text-[15px] text-dim">{line}</p>)}
          {hint.coats && <CoatedDie coats={hint.coats} />}
          {hint.sums.length > 0 && <div className="mt-1 grid gap-1 border-t border-line pt-1">{hint.sums.map((s) => <div key={s.title}><b className="text-[15px]">{s.title}</b><div className="max-sm:hidden"><Parts parts={s.parts.filter((p) => p.counts)} /></div><span className="ml-1.5 text-[14px] leading-tight text-dim sm:hidden">{s.parts.filter((p) => p.counts).map((p) => `${p.label} ${signed(p.value)}`).join(', ')}</span></div>)}</div>}
        </>
      )}
    </div>
  )
}

function Ending({ studio }: { studio: Studio }) {
  const { scene, snapshot: { shown } } = studio.session!
  const { winner, round } = shown.encounter!
  return (
    <div data-pad="ending" className="panel pointer-events-auto grid justify-items-center gap-3 px-6 py-4 text-center">
      <h2 className="title text-4xl">{winner === 'heroes' ? 'The heroes win' : winner === 'nobody' || winner === null ? 'Nobody is left standing' : winner === 'monsters' ? 'The monsters win' : `${sideName(winner)} win`.replace(/^the/, 'The')}</h2>
      <p className="text-dim">After {round} {round === 1 ? 'round' : 'rounds'}.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button className="btn btn-main" onClick={() => studio.play(undefined, scene)}>Again, new dice</button>
        <button className="btn" onClick={() => studio.play(studio.seed, scene)}>Again, same dice</button>
        {winner === 'heroes' && <><button className="btn" onClick={() => studio.playOn(true)}>Rest, then the next fight</button><button className="btn" onClick={() => studio.playOn(false)}>Next fight, no rest</button></>}
        {studio.leave ? <button className="btn" onClick={studio.leave}>Back to the title</button> : <button className="btn" onClick={() => studio.edit()}>Back to editing</button>}
      </div>
    </div>
  )
}
