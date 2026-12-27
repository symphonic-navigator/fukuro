// The fight on the screen: the order of turns, whoever is selected with their belt of skills, the card of whom one aims at, questions, log and numbers.
import { BAR_SIZE, onTheWay, sideName, type Ability, type LogLine } from '@fukuro/crpg'
import { currentActor, SLOTS } from '@fukuro/rules'
import { Bar, Cap, Die, Frame, Heading, Plank, toUi, uiHeight, uiWidth, unitSize, type Mark } from '@fukuro/ui'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { openChapter } from '../game/book.ts'
import { WHEEL_SIZE } from '../game/desk.ts'
import type { Studio } from '../studio.ts'
import { AbilityFacts } from '../ui/ability.tsx'
import { DiceTray } from '../ui/Dice.tsx'
import { Aims, FightMarks } from '../ui/Directed.tsx'
import { describeItem } from '../ui/items.ts'
import { Numbers } from '../ui/Numbers.tsx'
import { Parts, Pick } from '../ui/parts.tsx'
import { healthColor, personOf } from '../ui/people.tsx'
import { ScorePaper } from '../ui/ScorePaper.tsx'
import { content } from '../studio.ts'
import { Book } from './Book.tsx'
import { AimCard, PointerHint } from './Hint.tsx'
import { leanIn } from './look.ts'
import { FaceOf, Foot, HeroCard } from './parts.tsx'
import { BarSlot, Carried } from './Slots.tsx'
import { Wheels } from './Wheels.tsx'
import { NewsList, TaleEnding } from './World.tsx'

const ACTIONS = [['standard', 'Standard'], ['move', 'Move'], ['swift', 'Swift']] as const

export function Fight({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const { session } = commander
  const { shown, question, log, busy, notice } = session.snapshot
  const { side, inspected } = studio
  const desk = studio.desk!
  const encounter = shown.encounter!
  const over = encounter.winner !== null && !busy
  const writing = session.score.open
  const open = openChapter(studio) !== null
  useEffect(() => {
    const cover = () => {
      const u = unitSize()
      const top = studio.leave ? 0 : 60
      studio.cover(0, side && uiWidth() >= 900 ? 24 * u : 0, writing ? 124 + 42 * session.score.voices.length : top + (uiHeight() <= 500 ? 4 : 6) * u, writing ? 120 : (uiHeight() <= 500 ? 6 : 11) * u)
    }
    cover()
    // The paper takes room at the top; whoever acts comes out from under it.
    if (writing && commander.actor) studio.stage?.focus(commander.actor)
    addEventListener('resize', cover)
    return () => removeEventListener('resize', cover)
  }, [studio, side, writing, session.score.voices.length])
  const hint = commander.hint(studio.stepping)
  const at = commander.hit?.actor ?? null
  const card = hint !== null && at !== null && !over && !open
  const { complaint } = desk
  useEffect(() => {
    if (!complaint) return
    const timer = setTimeout(() => { desk.complaint = null; studio.say(studio.notice?.text ?? null, studio.notice?.bad) }, 3500)
    return () => clearTimeout(timer)
  }, [complaint, desk, studio])
  return (
    <div className="g-fight contents">
      {writing && !session.score.playing && <div className="score-dream" aria-hidden />}
      {writing ? <ScorePaper studio={studio} /> : <Order studio={studio} />}
      {!over && <Aims studio={studio} />}
      {studio.tale && !over && <FightMarks studio={studio} tale={studio.tale} />}
      {side !== null && (
        <aside className="g-side panel" data-ui-beside>
          <div className="g-tabs" role="tablist">
            <button type="button" role="tab" data-on={side === 'log' || undefined} aria-selected={side === 'log'} onClick={() => studio.showSide('log')}>Combat log</button>
            <button type="button" role="tab" data-on={side === 'numbers' || undefined} aria-selected={side === 'numbers'} onClick={() => studio.showSide('numbers')}>Creature</button>
            <button type="button" className="narrow" aria-label="Close" onClick={() => studio.showSide(null)}>×</button>
          </div>
          {side === 'log' ? <Log lines={log} /> : <Someone studio={studio} id={(inspected && shown.creatures[inspected] ? inspected : null) ?? currentActor(encounter)} />}
        </aside>
      )}
      {card && side === null && <AimCard studio={studio} hint={hint} id={at} />}
      {!over && !open && <><Foot studio={studio} /><Deck studio={studio} /></>}
      {!over && <Book studio={studio} />}
      <PointerHint studio={studio} hint={(card && side === null) || open ? null : hint} />
      {studio.tale && <NewsList tale={studio.tale} />}
      <DiceTray studio={studio} />
      <Wheels studio={studio} />
      <div className="g-messages">
        {(complaint ?? notice) && <button type="button" role="status" tabIndex={-1} data-ui-skip className="g-said" data-bad onClick={() => { desk.complaint = null; session.dismiss() }}>{complaint ?? notice}</button>}
        {question && (
          <Frame kind="small" role="alertdialog" aria-label="Question" className="g-ask">
            <div className="die">{typeof question.about['natural'] === 'number' && <Die value={question.about['natural']} size={Math.round(5 * unitSize())} />}<p className="words"><b>{question.prompt}</b>{typeof question.about['chance'] === 'number' && <><br />{question.about['chance']}% to hit</>}</p></div>
            <div className="to">
              {question.options.map((o) => <Plank key={o.id} onClick={() => void session.reply(o.id)}>{o.label}</Plank>)}
              {question.options.some((o) => o.id === 'yes') && <><button type="button" className="btn" title="Do not ask again" onClick={() => void session.reply('yes', true)}>Always</button><button type="button" className="btn" title="Do not ask again" onClick={() => void session.reply('no', true)}>Never</button></>}
            </div>
          </Frame>
        )}
        {over && (studio.tale ? <TaleEnding tale={studio.tale} /> : <Ending studio={studio} />)}
      </div>
    </div>
  )
}

/** Whoever comes next stands at the top. Those who can act in any order they like are joined. */
function Order({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const { shown } = commander.session.snapshot
  const encounter = shown.encounter!
  const current = currentActor(encounter)
  const { group } = commander
  const entries = encounter.order.filter((e) => shown.creatures[e.creature])
  // Whoever goes on now moves to the front of the order; on the screen everybody of the group keeps their place.
  const joined = entries.filter((e) => group.includes(e.creature)).sort((a, b) => b.initiative - a.initiative || a.creature.localeCompare(b.creature))
  const blocks: string[][] = []
  for (const { creature: id } of entries) {
    if (!group.includes(id)) blocks.push([id])
    else if (id === entries.find((e) => group.includes(e.creature))!.creature) blocks.push(joined.map((e) => e.creature))
  }
  return (
    <ol className="g-order" aria-label="Order of turns">
      <li className="round">{encounter.surprise ? 'Surprise' : `Round ${encounter.round}`}</li>
      {blocks.map((ids) => (
        <li key={ids.join()} data-many={ids.length > 1 || undefined} title={ids.length > 1 ? 'They act together: switch between them whenever you like' : undefined}>
          {ids.map((id) => {
            const p = personOf(shown, id)
            const target = commander.aimsAt(id)
            const share = p.hp / Math.max(1, p.max)
            return (
              <button key={id} type="button" data-theirs={!p.hero || undefined} aria-current={id === current} data-target={target || undefined} data-out={!p.up || undefined} title={`${p.name}, ${p.dead ? 'dead' : `${p.hp} of ${p.max} hit points`}`} aria-label={p.name}
                onPointerEnter={(e) => { if (e.pointerType !== 'touch') commander.pointAt(id) }} onPointerLeave={() => commander.point(null)}
                onClick={() => { if (target) commander.clickOn(id); else { studio.inspect(id); studio.stage?.focus(id) } }}
              ><FaceOf studio={studio} person={p} /><Bar value={share} color={share > 0.5 ? p.color : healthColor(share)} /></button>
            )
          })}
        </li>
      ))}
    </ol>
  )
}

/** The bottom of the fight: the others, whoever is selected and what is left of their turn, their skills, and the end of the turn. */
function Deck({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const desk = studio.desk!
  const { session, options, actor, armed, group } = commander
  const { state, shown, busy } = session.snapshot
  const { score } = session
  const { selected, carried } = desk
  const [pointed, setPointed] = useState<{ slot: number; place: DOMRect } | null>(null)
  // The controller marks a slot without the mouse being there.
  const { slot: marked, active, type } = studio.pad
  useLayoutEffect(() => {
    const it = marked === null ? null : document.querySelector(`.g-deck [data-slot="${marked}"]`)
    setPointed(it && marked !== null ? { slot: marked, place: it.getBoundingClientRect() } : null)
  }, [marked])
  if (!selected || !state.creatures[selected]) return null
  const person = personOf(shown, selected)
  const mine = actor === selected
  const slots = desk.slots(selected)
  const about = pointed && slots[pointed.slot]
  const aim = commander.aiming()
  const current = shown.encounter ? currentActor(shown.encounter) : null
  const leftOf = (id: string): { cost: Mark; spent: boolean }[] | undefined => {
    const turn = state.encounter?.turns[id]
    if (!group.includes(id)) return undefined
    const begun = id === actor || state.encounter!.waiting.includes(id)
    return ACTIONS.map(([cost]) => ({ cost, spent: begun && turn !== undefined && turn[cost] < 1 }))
  }
  const card = (id: string) => {
    const target = commander.aimsAt(id)
    return <HeroCard key={id} studio={studio} id={id} on={false} acting={busy && id === current} ready={group.includes(id) && id !== actor} aimed={target} left={leftOf(id)} note={target ? 'Aim at them' : group.includes(id) && id !== actor ? 'Can act now' : undefined} onPress={() => { if (target) commander.clickOn(id); else desk.select(id) }} onOpen={() => { if (!target) desk.open('hero') }} />
  }
  const target = commander.aimsAt(selected)
  const second = slots.slice(WHEEL_SIZE)
  const row = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => <BarSlot key={from + i} studio={studio} index={from + i} ability={slots[from + i] ?? null} mine={mine} onPress={() => { if (desk.carried) desk.lay(from + i); else desk.use(from + i) }} onLook={(place) => setPointed(place ? { slot: from + i, place } : null)} />)
  const far = studio.tale && session.runs && !mine && current && desk.party.includes(current) && onTheWay(state, current, content)
  return (
    <div className="g-deck">
      {!score.open && desk.party.length > 1 && <div className="g-mates" role="group" aria-label="Party">{desk.party.filter((id) => id !== selected).map(card)}</div>}
      <button type="button" className="g-acting" tabIndex={-1} data-person={selected} data-aimed={target || undefined} title={target ? `Aim at ${person.name}` : 'Numbers, gear and skills'} onClick={() => { if (target) commander.clickOn(selected); else studio.stage?.focus(selected) }} onDoubleClick={() => { if (!target) desk.open('hero') }}><Frame kind="small" as="span" lean={leanIn(studio, selected)}><FaceOf studio={studio} person={person} /></Frame></button>
      <div className="g-acting-line">
        <p><b className="g-name">{person.name}</b><span className="g-hp">{person.dead ? 'dead' : person.hp}{!person.dead && <small> / {person.max}</small>}</span></p>
        {mine && options
          ? <p className="g-actions">{ACTIONS.map(([cost, name]) => <span key={cost} data-spent={options.turn[cost] < 1 || undefined} title={`${name} action${options.turn[cost] >= 1 ? '' : ', used'}`}><i />{name}</span>)}</p>
          : <p className="g-soft">{score.playing ? 'The score plays' : current === selected ? 'Acting' : `${current ? shown.creatures[current]?.name : 'Nobody'} acts`}</p>}
        {(aim || armed) && <p className="g-arming"><b>{aim ? aim.option.name : armed!.kind === 'delay' ? 'Act after whom?' : slots.find((a) => a && commander.isArmed(a))?.name ?? 'Aim'}{aim?.option.kind === 'creatures' && aim.option.count > 1 ? `: ${commander.chosen.length} of ${aim.option.count}` : ''}</b>
          {(aim?.option.kind === 'self' || commander.chosen.length > 0) && <button type="button" className="btn btn-main" onClick={() => commander.confirm()}>Do it</button>}<button type="button" className="btn" onClick={() => commander.arm(null)}>Never mind</button></p>}
      </div>
      <div className="g-belts" data-pad="bar" role="group" aria-label={`Skills of ${person.name}`}>
        {(carried || second.some(Boolean)) && <div className="g-belt" data-small>{row(WHEEL_SIZE, BAR_SIZE)}</div>}
        <div className="g-belt"><Cap name="lb" type={type} />{row(0, WHEEL_SIZE)}<Cap name="rb" type={type} /></div>
      </div>
      <div className="g-ends">
        {mine && options?.work && options.work.of > 1 && <button type="button" className="btn" title="What you have done so far is lost" onClick={() => commander.order({ type: 'let-go', actor: selected })}>Break it off</button>}
        {mine && options?.standUp === null && <button type="button" className="btn" title="Move action, provokes" onClick={() => commander.order({ type: 'stand-up', actor: selected })}>Stand up</button>}
        {far && <button type="button" className="btn" title="Heroes who are far away run to the fight by themselves. Stop that, and lead them yourself." onClick={() => session.setRuns(false)}>Lead them myself</button>}
        {studio.tale && !session.runs && <button type="button" className="btn" title="Heroes who are far away run to the fight by themselves" onClick={() => session.setRuns(true)}>Let them run</button>}
        {shown.encounter?.surprise && <b className="g-good" title="Whoever knew of the fight has one standard or move action before the others notice">Surprise: one action each</b>}
        {score.open && !score.playing ? <Plank disabled={!score.ready} onClick={() => void score.play()}>Play</Plank> : actor ? <Plank onClick={() => commander.order({ type: 'end-turn', actor })}>End turn</Plank> : busy && <Plank onClick={() => session.skip()}>Skip</Plank>}
      </div>
      {about && pointed && !carried && <SlotFacts ability={about} place={pointed.place} studio={studio} id={selected} />}
      {!active && <Carried studio={studio} />}
    </div>
  )
}
function SlotFacts({ ability, place, studio, id }: { ability: Ability; place: DOMRect; studio: Studio; id: string }) {
  const width = 21 * unitSize()
  return <div className="g-slot-facts" style={{ left: Math.max(6, Math.min(uiWidth() - width - 8, toUi(place.left + place.width / 2) - width / 2)), bottom: uiHeight() - toUi(place.top) + 12 }}><AbilityFacts ability={ability} state={studio.session!.snapshot.state} id={id} /></div>
}

const TONES: Record<LogLine['tone'], string> = { turn: 'g-log-turn', good: 'g-good', bad: 'g-bad', plain: '', quiet: 'g-soft' }
function Log({ lines }: { lines: LogLine[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  useEffect(() => { if (stick.current && ref.current) ref.current.scrollTop = ref.current.scrollHeight }, [lines])
  return (
    <div ref={ref} role="log" className="g-log" onScroll={(e) => { const it = e.currentTarget; stick.current = it.scrollHeight - it.scrollTop - it.clientHeight < 40 }}>
      {lines.slice(-250).map((line) => (line.details.length === 0
        ? <p key={line.seq} className={TONES[line.tone]}>{line.text}</p>
        : <details key={line.seq}><summary className={TONES[line.tone]}>{line.text}</summary><div>{line.details.map((d, i) => <div key={i}><b>{d.title}</b>{d.note && <p className="g-soft">{d.note}</p>}<Parts parts={d.parts} /></div>)}</div></details>))}
    </div>
  )
}
/** The numbers of anybody in the fight. */
function Someone({ studio, id }: { studio: Studio; id: string | null }) {
  const session = studio.session!
  const { shown } = session.snapshot
  if (!id || !shown.creatures[id]) return null
  const creature = shown.creatures[id]
  const items = Object.values(shown.items).filter((i) => i.where.at === 'worn' && i.where.creature === id)
  return (
    <div className="g-log g-someone">
      <h3>{creature.name}</h3>
      <p className="g-soft">{SLOTS.flatMap((slot) => items.filter((i) => i.where.at === 'worn' && i.where.slot === slot)).map((i) => describeItem({ item: i.base, ...(i.name ? { name: i.name } : {}), enhancement: i.enhancement, masterwork: i.masterwork, properties: i.properties })).join(', ')}</p>
      <Numbers state={shown} id={id} />
      <div className="flex gap-1" role="group" aria-label="Played by">{(['player', 'ai'] as const).map((c) => <button key={c} type="button" className="btn flex-1" aria-pressed={creature.controller === c} onClick={() => session.setController(id, c)}>{c === 'ai' ? 'Computer plays' : 'I play'}</button>)}</div>
      <label className="grid gap-1"><span>Attacks of opportunity</span><Pick label="Attacks of opportunity" value={creature.policies['opportunity'] ?? ''} empty="Ask me" onPick={(v) => session.setPolicy(id, 'opportunity', v || null)} options={[{ value: 'yes', label: 'Always' }, { value: 'no', label: 'Never' }]} /></label>
    </div>
  )
}
function Ending({ studio }: { studio: Studio }) {
  const { scene, snapshot: { shown } } = studio.session!
  const { winner, round } = shown.encounter!
  return (
    <Frame kind="big" data-pad="ending" className="g-ask">
      <Heading sub={`After ${round} ${round === 1 ? 'round' : 'rounds'}.`}>{winner === 'heroes' ? 'The heroes win' : winner === 'nobody' || winner === null ? 'Nobody is left standing' : winner === 'monsters' ? 'The monsters win' : `${sideName(winner)} win`.replace(/^the/, 'The')}</Heading>
      <div className="to">
        <Plank data-first onClick={() => studio.play(undefined, scene)}>Again, new dice</Plank>
        <Plank onClick={() => studio.play(studio.seed, scene)}>Again, same dice</Plank>
        {winner === 'heroes' && <><Plank onClick={() => studio.playOn(true)}>Rest, then the next fight</Plank><Plank onClick={() => studio.playOn(false)}>Next fight, no rest</Plank></>}
        {studio.leave ? <Plank onClick={studio.leave}>Back to the title</Plank> : <Plank onClick={() => studio.edit()}>Back to editing</Plank>}
      </div>
    </Frame>
  )
}
