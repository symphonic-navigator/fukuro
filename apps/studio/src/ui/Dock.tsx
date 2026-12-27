// The bottom of the screen in a fight: who is selected and what is left of the turn, the skill bar, and the party.
import { currentActor } from '@fukuro/rules'
import { BAR_SIZE, keyOf, onTheWay, type Ability, type Shortcut } from '@fukuro/crpg'
import { Carrier, CostMark, Ghost, PartyCard, Slot, type Mark, toUi, uiHeight, uiWidth } from '@fukuro/ui'
import { useEffect, useLayoutEffect, useState } from 'react'
import type { Desk } from '../game/desk.ts'
import { markOf, symbolOf } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'
import { AbilityFacts } from './ability.tsx'
import { healthColor, personOf, pictureOf } from './people.tsx'

/** Dragging with the mouse ends in the same place as taking and putting with a controller: on the desk. */
const carriers = new WeakMap<Desk, Carrier<Shortcut>>()
export function carrierOf(desk: Desk): Carrier<Shortcut> {
  let carrier = carriers.get(desk)
  if (!carrier) {
    const made: Carrier<Shortcut> = new Carrier(() => { if (made.load) desk.take(made.load.thing, made.load.from); else if (desk.carried) desk.lay(null) })
    carriers.set(desk, (carrier = made))
  }
  return carrier
}
/** Where something dragged lands: in a slot, or outside, which empties the slot it came from. */
export const landOn = (desk: Desk) => (slot: number | null, load: { thing: Shortcut; from: number | null }): void => {
  if (slot !== null) desk.put(slot, load.thing, load.from)
  else if (load.from !== null) desk.clear(load.from)
}
const KEYS = '1234567890'
const PIPS = [['standard', 'Standard action'], ['move', 'Move action'], ['swift', 'Swift action']] as const

export function Dock({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const desk = studio.desk!
  const { session, options, actor, armed } = commander
  const { state, shown, busy } = session.snapshot
  const { score } = session
  const { selected, complaint, carried } = desk
  const [pointed, setPointed] = useState<{ slot: number; place: DOMRect } | null>(null)
  useEffect(() => {
    if (!complaint) return
    const timer = setTimeout(() => { desk.complaint = null; studio.say(studio.notice?.text ?? null, studio.notice?.bad) }, 3500)
    return () => clearTimeout(timer)
  }, [complaint, desk, studio])
  // The controller marks a slot without the mouse being there.
  const { slot: marked } = studio.pad
  useLayoutEffect(() => {
    const it = marked === null ? null : document.querySelector(`.dock [data-slot="${marked}"]`)
    setPointed(it && marked !== null ? { slot: marked, place: it.getBoundingClientRect() } : null)
  }, [marked])
  if (!selected || !state.creatures[selected]) return null
  const person = personOf(shown, selected)
  const mine = actor === selected
  const slots = desk.slots(selected)
  const about = pointed && slots[pointed.slot]
  const aim = commander.aiming()
  const { group } = commander
  const current = shown.encounter ? currentActor(shown.encounter) : null
  const turnOf = (id: string): { cost: Mark; spent: boolean }[] | undefined => {
    const turn = state.encounter?.turns[id]
    if (!group.includes(id)) return undefined
    const begun = id === actor || state.encounter!.waiting.includes(id)
    return PIPS.map(([cost]) => ({ cost, spent: begun && turn !== undefined && turn[cost] < 1 }))
  }
  return (
    <div className="dock pointer-events-none *:pointer-events-auto" data-pad="dock" data-ui-beside>
      {complaint && <p role="status" className="panel border-blood px-3 py-1 text-[#ff9d8c]">{complaint}</p>}
      {aim || armed ? (
        <div className="panel flex items-center gap-3 px-3 py-1">
          <span className="font-bold text-jade">{aim ? aim.option.name : armed!.kind === 'delay' ? 'Act after whom?' : slots.find((a) => a && commander.isArmed(a))?.name ?? 'Aim'}{aim?.option.kind === 'creatures' && aim.option.count > 1 ? `: ${commander.chosen.length} of ${aim.option.count}` : ''}</span>
          {(aim?.option.kind === 'self' || commander.chosen.length > 0) && <button className="btn btn-main" onClick={() => commander.confirm()}>Do it</button>}
          <button className="btn" onClick={() => commander.arm(null)}>Cancel</button>
        </div>
      ) : null}
      <div className="dock-tools">
        <div className="dock-side justify-self-end">
          <div className="panel flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5">
            <b className="title text-2xl">{person.name}</b>
            {mine && options
              ? <span className="flex items-center gap-2.5">{PIPS.map(([cost, name]) => <span key={cost} title={`${name}${options.turn[cost] >= 1 ? '' : ', used'}`} className="scale-150"><CostMark cost={cost} spent={options.turn[cost] < 1} /></span>)}</span>
              : <span className="text-dim">{score.playing ? 'The score plays' : current === selected ? 'acting' : `${current ? shown.creatures[current]?.name : 'Nobody'} acts`}</span>}
          </div>
          {mine && options?.work && options.work.of > 1 && <button className="btn" title="What you have done so far is lost" onClick={() => commander.order({ type: 'let-go', actor: selected })}>Break it off</button>}
          {mine && options?.standUp === null && <button className="btn" title="Move action, provokes" onClick={() => commander.order({ type: 'stand-up', actor: selected })}>Stand up</button>}
        </div>
        <div className="dock-bar" data-pad="bar" role="group" aria-label={`Skills of ${person.name}`}>
          {Array.from({ length: BAR_SIZE }, (_, i) => <BarSlot key={i} studio={studio} index={i} ability={slots[i] ?? null} mine={mine} onLook={(place) => setPointed(place ? { slot: i, place } : null)} />)}
        </div>
        <div className="dock-side">
          {studio.tale && session.runs && !mine && current && desk.party.includes(current) && onTheWay(state, current, content) && <button className="btn" title="Heroes who are far away run to the fight by themselves. Stop that, and lead them yourself." onClick={() => session.setRuns(false)}>Lead them myself</button>}
          {studio.tale && !session.runs && <button className="btn" title="Heroes who are far away run to the fight by themselves" onClick={() => session.setRuns(true)}>Let them run</button>}
          {shown.encounter?.surprise && <span className="dock-word panel px-3 py-1.5 text-jade" title="Whoever knew of the fight has one standard or move action before the others notice">Surprise: one action each</span>}
          <button className="btn" aria-pressed={desk.page !== null} title="Skills, spells, numbers and gear (B)" onClick={() => desk.toggle()}>Book</button>
          {actor && !score.open && <button className="btn" title="Write down what everybody does, then play it as one (P)" onClick={() => score.begin()}>Score</button>}
          {score.open && !score.playing ? <button className="btn btn-main" title="Space" disabled={!score.ready} onClick={() => void score.play()}>Play</button> : actor ? <button className="btn btn-main" title="Space" onClick={() => commander.order({ type: 'end-turn', actor })}>End turn</button> : busy && <button className="btn" onClick={() => session.skip()}>Skip</button>}
        </div>
      </div>
      {!score.open && <div className="dock-party" role="group" aria-label="Party">
        {desk.party.map((id) => {
          const p = personOf(shown, id)
          const share = p.hp / Math.max(1, p.max)
          const target = commander.aimsAt(id)
          return (
            <PartyCard
              key={id} id={id} name={p.name} face={p.face} picture={pictureOf(studio, p)} back={p.back} health={share} hp={p.dead ? 'dead' : `${p.hp}/${p.max}`} color={healthColor(share)} effects={p.effects} left={turnOf(id)}
              selected={id === selected} acting={id === actor || (busy && id === current)} ready={group.includes(id) && id !== actor} down={!p.up}
              note={target ? `Aim at ${p.name}` : group.includes(id) && id !== actor ? `${p.name} can act now` : p.name}
              onPress={() => { if (target) commander.clickOn(id); else if (id === selected) studio.stage?.focus(id); else desk.select(id) }} onOpen={() => { if (!target) desk.open('hero') }}
            />
          )
        })}
      </div>}
      {about && pointed && !carried && (
        <div className="panel pointer-events-none fixed z-30 w-72 p-3" style={{ left: Math.max(6, Math.min(uiWidth() - 294, toUi(pointed.place.left + pointed.place.width / 2) - 144)), bottom: uiHeight() - toUi(pointed.place.top) + 14 + (pointed.slot >= BAR_SIZE / 2 ? toUi(pointed.place.height) + 3 : 0) }}>
          {desk.page ? <p><b>{about.name}</b>{about.problem && <span className="text-dim">, {about.problem}</span>}</p> : <AbilityFacts ability={about} state={state} id={selected} />}
        </div>
      )}
      {carried && !studio.pad.active && <Carried studio={studio} shortcut={carried.shortcut} />}
    </div>
  )
}
function Carried({ studio, shortcut }: { studio: Studio; shortcut: Shortcut }) {
  const { state } = studio.session!.snapshot
  const desk = studio.desk!
  const known = studio.commander!.kitOf(desk.selected!).find((a) => a.key === keyOf(shortcut))
  return <Ghost {...symbolOf(known ?? ({ shortcut, weapon: null, on: null } as Ability), state, content)} />
}
function BarSlot({ studio, index, ability, mine, onLook }: { studio: Studio; index: number; ability: Ability | null; mine: boolean; onLook: (place: DOMRect | null) => void }) {
  const desk = studio.desk!
  const { state } = studio.session!.snapshot
  const symbol = ability && symbolOf(ability, state, content)
  const press = () => {
    if (desk.carried) desk.lay(index)
    else if (ability && desk.page && studio.pad.active) desk.take(ability.shortcut, index)
    else desk.use(index)
  }
  return (
    <Slot
      index={index} glyph={symbol?.glyph} color={symbol?.color} name={ability?.name} cost={ability ? markOf(ability.cost) : undefined} count={ability?.left} problem={ability?.problem} label={studio.pad.active || index >= 10 ? undefined : KEYS[index]}
      armed={mine && ability !== null && studio.commander!.isArmed(ability)} on={ability?.on === true} wanting={desk.carried !== null} about={ability?.key}
      onPress={press} onLook={onLook} onTake={(e) => { if (ability && !desk.carried) carrierOf(desk).press(e, ability.shortcut, index, landOn(desk)) }} {...(ability ? { onMore: () => desk.openAt(ability) } : {})}
    />
  )
}
