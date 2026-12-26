// The fight: who comes when, the log, and what the one whose turn it is can do.
import { currentActor, look, SLOTS, type AnyCommand, type Cost } from '@fukuro/rules'
import type { LogLine } from '@fukuro/crpg'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SIDE_COLORS } from '../game/looks.ts'
import type { Armed, Commander } from '../game/commander.ts'
import { content, type Studio } from '../studio.ts'
import { describeItem, fitsInto, SLOT_NAMES } from './items.ts'
import { PadBar } from './PadBar.tsx'
import { Numbers } from './Numbers.tsx'
import { Parts, Pick } from './parts.tsx'

export function Play({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const { session } = commander
  const { shown, question, log, busy, notice } = session.snapshot
  const { side } = studio
  const setSide = studio.showSide.bind(studio)
  const withPad = studio.pad.active
  const encounter = shown.encounter!
  const over = encounter.winner !== null && !busy
  const { inspected } = studio
  useEffect(() => {
    const cover = () => studio.cover(0, side && innerWidth >= 900 ? 376 : 0, 120, withPad ? 150 : 110)
    cover()
    addEventListener('resize', cover)
    return () => removeEventListener('resize', cover)
  }, [side, studio, withPad])
  return (
    <>
      <Order studio={studio} />
      <aside className={`panel absolute bottom-40 right-2 top-32 flex w-[min(360px,calc(100vw-16px))] flex-col p-2 sm:bottom-36 ${side === null ? 'hidden' : ''}`}>
        <div className="mb-2 flex gap-2" role="tablist">
          <button role="tab" className="btn flex-1" aria-selected={side === 'log'} onClick={() => setSide('log')}>Combat log</button>
          <button role="tab" className="btn flex-1" aria-selected={side === 'numbers'} onClick={() => setSide('numbers')}>Creature</button>
          <button className="btn px-3" aria-label="Close" onClick={() => setSide(null)}>×</button>
        </div>
        {side === 'log' ? <Log lines={log} /> : <Someone studio={studio} id={(inspected && shown.creatures[inspected] ? inspected : null) ?? currentActor(encounter)} />}
      </aside>
      {side === null && <button className="btn absolute right-2 top-32" onClick={() => setSide('log')}>Combat log</button>}
      <PointerHint studio={studio} commander={commander} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 grid grid-cols-[minmax(0,1fr)] justify-items-center gap-2 p-2 *:pointer-events-auto">
        {notice && <button role="status" className="panel border-blood px-4 py-1.5" onClick={() => session.dismiss()}>{notice}</button>}
        {question && (
          <div role="alertdialog" aria-label="Question" className="panel grid max-w-xl gap-2 border-jade p-4">
            <p className="text-lg font-bold">{question.prompt}</p>
            {typeof question.about['chance'] === 'number' && <p className="text-dim">{question.about['chance']}% to hit</p>}
            <div className="flex flex-wrap gap-2">
              {question.options.map((o) => <button key={o.id} className={`btn ${o.id === 'yes' ? 'btn-main' : ''}`} onClick={() => void session.reply(o.id)}>{o.label}</button>)}
              {question.options.some((o) => o.id === 'yes') && <><button className="btn" onClick={() => void session.reply('yes', true)}>Always</button><button className="btn" onClick={() => void session.reply('no', true)}>Never</button></>}
            </div>
          </div>
        )}
        {over ? <Ending studio={studio} /> : <Actions commander={commander} />}
        <PadBar studio={studio} />
      </div>
    </>
  )
}

function Order({ studio }: { studio: Studio }) {
  const { shown } = studio.session!.snapshot
  const encounter = shown.encounter!
  const current = currentActor(encounter)
  const health = look(shown, content, (w) => Object.fromEntries(encounter.order.filter((e) => shown.creatures[e.creature]).map(({ creature: id }) => [id, { hp: w.hp(id), max: w.stat(id, 'hp').total, up: w.isUp(id) }])))
  return (
    <div className="absolute inset-x-2 top-16 flex justify-center">
      <ol className="panel flex max-w-full items-stretch gap-1 overflow-x-auto p-1" aria-label="Order of turns">
        <li className="title grid flex-none place-items-center px-3 text-xl">{encounter.surprise ? 'Surprise' : `Round ${encounter.round}`}</li>
        {encounter.order.filter((e) => shown.creatures[e.creature]).map(({ creature: id }) => {
          const creature = shown.creatures[id]!
          const { hp, max, up } = health[id]!
          return (
            <li key={id} className="flex-none">
              <button className={`relative grid min-w-20 rounded px-2.5 pb-2 pt-0.5 text-left ${id === current ? 'bg-bone text-ground' : 'hover:bg-raised'} ${up ? '' : 'opacity-50'}`} onClick={() => { studio.inspect(id); studio.stage?.focus(id) }} aria-current={id === current}>
                <span className="font-bold">{creature.name}</span><span className="text-sm opacity-75">{creature.dead ? 'dead' : `${hp} HP`}{creature.controller === 'ai' ? '' : ' · me'}</span>
                <span className="absolute inset-x-2 bottom-1 h-1 overflow-hidden rounded bg-ground/40"><i className="block h-full rounded" style={{ width: `${Math.max(0, Math.min(1, hp / Math.max(1, max))) * 100}%`, background: creature.side === 'heroes' ? SIDE_COLORS.heroes : SIDE_COLORS.monsters }} /></span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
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

function Someone({ studio, id }: { studio: Studio; id: string | null }) {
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
function PointerHint({ studio, commander }: { studio: Studio; commander: Commander }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef({ x: 0, y: 0 })
  const place = () => {
    const it = ref.current
    if (!it) return
    const [w, h, { x, y }] = [it.offsetWidth, it.offsetHeight, last.current]
    it.style.transform = `translate(${Math.max(4, Math.min(innerWidth - w - 8, x + 20))}px, ${Math.max(4, y + h + 30 > innerHeight ? y - h - 14 : y + 20)}px)`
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
  const hint = commander.hint(studio.stepping)
  return (
    <div ref={ref} className={`panel pointer-events-none absolute left-0 top-0 z-10 w-max max-w-72 px-3 py-2 ${hint ? '' : 'invisible'}`}>
      {hint && (
        <>
          <p className="flex items-baseline justify-between gap-4 font-bold">{hint.title}{hint.chance !== undefined && <span className="title text-3xl text-jade">{hint.chance}%</span>}</p>
          {hint.problem && <p className="text-blood">{hint.problem}</p>}
          {hint.lines.map((line, i) => <p key={i} className="text-[15px] text-dim">{line}</p>)}
          {hint.sums.length > 0 && <div className="mt-1 grid gap-1 border-t border-line pt-1">{hint.sums.map((s) => <div key={s.title}><b className="text-[15px]">{s.title}</b><Parts parts={s.parts.filter((p) => p.counts)} /></div>)}</div>}
        </>
      )}
    </div>
  )
}

const COST: Record<Cost, string> = { free: 'free', swift: 'swift', immediate: 'immediate', move: 'move', standard: 'standard', 'full-round': 'whole turn', '1-round': 'a full round' }
type Menu = 'spells' | 'more' | null
function Actions({ commander }: { commander: Commander }) {
  const { options, armed, session } = commander
  const [menu, setMenu] = useState<Menu>(null)
  const actor = options?.actor
  useEffect(() => setMenu(null), [actor])
  if (!options || !actor) {
    const { shown, busy } = session.snapshot
    const current = shown.encounter ? currentActor(shown.encounter) : null
    return <div className="panel flex items-center gap-3 px-4 py-2"><span>{current ? `${shown.creatures[current]?.name} acts` : ''}</span>{busy && <button className="btn" onClick={() => session.skip()}>Skip</button>}</div>
  }
  const { state } = session.snapshot
  const creature = state.creatures[actor]!
  const { turn } = options
  const button = (key: string, label: string, act: Armed | (() => void), problem: string | null, note?: string) => (
    <button key={key} className="btn" disabled={problem !== null} title={problem ?? note} aria-pressed={typeof act !== 'function' && JSON.stringify(armed) === JSON.stringify(act)} onClick={() => { setMenu(null); if (typeof act === 'function') act(); else commander.arm(act) }}>{label}</button>
  )
  const order = (command: AnyCommand) => () => commander.order(command)
  const none = (list: { problem: string | null }[], otherwise: string) => (list.some((t) => t.problem === null) ? null : (list[0]?.problem ?? otherwise))
  const hands = Object.values(state.items).filter((i) => i.where.at === 'carried' && i.where.creature === actor && (fitsInto(i.base, 'main-hand') || fitsInto(i.base, 'off-hand')))
  const here = state.encounter!.positions[actor]!
  const lying = Object.values(state.items).filter((i) => i.where.at === 'ground' && i.where.point && Math.max(Math.abs(i.where.point.x - here.x), Math.abs(i.where.point.y - here.y)) <= 2)
  const nameOf = (i: (typeof hands)[number]) => describeItem({ item: i.base, ...(i.name ? { name: i.name } : {}), enhancement: i.enhancement, masterwork: i.masterwork, properties: i.properties })
  const aim = commander.aiming()
  const later = state.encounter!.order.slice(state.encounter!.current + 1).filter((e) => state.creatures[e.creature] && !state.creatures[e.creature]!.dead)
  const stances = options.actions.filter((a) => a.toggled !== null)
  const spellLevels = [...new Set(options.spells.map((s) => s.level))].sort()
  return (
    <>
      {menu && (
        <div data-pad="menu" className="panel grid max-h-[45dvh] w-[min(720px,calc(100vw-16px))] gap-3 overflow-y-auto p-3">
          {menu === 'spells' && (
            <>
              <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={commander.defensive} onChange={(e) => commander.setDefensive(e.target.checked)} />Cast defensively: no attacks of opportunity, but a concentration check</label>
              {spellLevels.map((level) => (
                <div key={level} className="grid gap-1.5"><h3 className="font-bold">Level {level}</h3>
                  <div className="flex flex-wrap gap-1.5">{options.spells.filter((s) => s.level === level).map((s) => button(`${s.book}${s.spell}`, `${s.name}${Number.isFinite(s.left) && s.left !== 1 ? ` ×${s.left}` : ''}`, s.kind === 'self' && content.action(s.spell).target.kind === 'self' ? order({ type: 'cast', actor, book: s.book, spell: s.spell, level: s.level, defensive: commander.defensive }) : { kind: 'spell', spell: s.spell, book: s.book, level: s.level }, s.problem, `${s.text} (${COST[s.cost]}${s.range > 0 ? `, ${s.range} feet` : ''})`))}</div></div>
              ))}
            </>
          )}
          {menu === 'more' && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {button('trip', 'Trip', { kind: 'trip' }, none(options.trip, 'nobody there'))}
                {button('disarm', 'Disarm', { kind: 'disarm' }, none(options.disarm, 'nobody there'))}
                {button('withdraw', 'Withdraw', { kind: 'withdraw' }, turn.standard >= 1 && turn.move >= 1 && !turn.moved && !turn.stepped && options.moves.length > 0 ? null : 'needs a whole turn', 'Leave a fight: the first square does not provoke')}
                {button('defense', 'Total defense', order({ type: 'total-defense', actor }), options.totalDefense, '+4 to AC until the next turn')}
                {button('search', 'Search', order({ type: 'search', actor }), options.search, 'Look for hidden things within 10 feet. Move action')}
                {([['enemy-approaches', 'Strike who comes close'], ['enemy-casts', 'Strike who casts'], ['enemy-attacks', 'Strike who attacks']] as const).map(([trigger, label]) => button(trigger, label, order({ type: 'ready', actor, trigger }), options.totalDefense, 'Wait with an attack until it happens; ends the turn'))}
              </div>
              {later.length > 0 && turn.standard >= 1 && !turn.moved && !turn.stepped && <label className="flex items-center gap-2"><span className="flex-none">Act later, after</span><Pick label="Act after" value="" empty="Choose" onPick={(after) => { if (after) commander.order({ type: 'delay', actor, after }) }} options={later.map((e) => ({ value: e.creature, label: state.creatures[e.creature]!.name }))} /></label>}
              {(options.potions.length > 0 || hands.length > 0 || lying.length > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {options.potions.map((p) => button(p.item, `Drink ${p.name}`, order({ type: 'use-item', actor, item: p.item }), p.problem, 'Standard action, provokes'))}
                  {hands.flatMap((i) => (['main-hand', 'off-hand'] as const).filter((slot) => fitsInto(i.base, slot) && !(slot === 'off-hand' && content.item(i.base).weapon)).map((slot) => button(`${i.id}${slot}`, `Draw ${nameOf(i)}`, order({ type: 'equip', actor, item: i.id, slot }), turn.move >= 1 || turn.standard >= 1 ? null : 'no move action left', `Into the ${SLOT_NAMES[slot].toLowerCase()}, a move action`)))}
                  {lying.map((i) => button(i.id, `Pick up ${nameOf(i)}`, order({ type: 'pick-up', actor, item: i.id }), turn.move >= 1 || turn.standard >= 1 ? null : 'no move action left', 'Move action, provokes'))}
                </div>
              )}
            </>
          )}
        </div>
      )}
      <div data-pad="actions" className="panel w-max max-w-full p-2">
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <b className="title text-2xl">{creature.name}</b>
          <span className="flex gap-3 text-[15px]">{([['Standard', turn.standard], ['Move', turn.move], ['Swift', turn.swift]] as const).map(([name, left]) => <span key={name} className={left >= 1 ? '' : 'text-dim line-through'}><span className={left >= 1 ? 'text-jade' : ''}>{left >= 1 ? '●' : '○'}</span> {name}</span>)}</span>
          {aim ? (
            <span className="flex items-center gap-2 text-jade">{aim.option.name}{aim.option.kind === 'creatures' && aim.option.count > 1 ? `: ${commander.chosen.length} of ${aim.option.count}` : ''}
              {(aim.option.kind === 'self' || commander.chosen.length > 0) && <button className="btn btn-main" onClick={() => commander.confirm()}>Do it</button>}
              <button className="btn" onClick={() => commander.arm(null)}>Cancel</button></span>
          ) : armed && <button className="btn" onClick={() => commander.arm(null)}>Cancel</button>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {options.standUp === null && button('stand', 'Stand up', order({ type: 'stand-up', actor }), null, 'Move action, provokes')}
          {options.attacks.map((a) => button(`${a.weapon}${a.thrown}`, `${a.thrown ? 'Throw ' : ''}${a.name}`, { kind: 'attack', weapon: a.weapon, thrown: a.thrown }, a.problem, 'One attack, standard action'))}
          {(options.fullAttack.running || options.fullAttack.slots.length > 1 || options.styles.length > 0) && button('full', options.fullAttack.running ? `Next attack (${options.fullAttack.slots.length} left)` : `Full attack ×${options.fullAttack.slots.length}`, { kind: 'full-attack', style: [] }, options.fullAttack.problem, 'All attacks, needs a whole turn')}
          {!options.fullAttack.running && options.styles.map((s) => button(s.id, s.name, { kind: 'full-attack', style: [s.id] }, options.fullAttack.problem, 'A full attack in this style'))}
          {button('charge', 'Charge', { kind: 'charge' }, none(options.charge, 'nobody there'), '+2 to hit, −2 to AC, needs a whole turn')}
          {button('step', '5-foot step', { kind: 'step' }, options.steps.length > 0 ? null : 'not now', 'Does not provoke. Also: Shift and click')}
          {options.actions.filter((a) => a.toggled === null).map((a) => button(a.id, `${a.name}${a.uses === null ? '' : ` ×${a.uses}`}`, a.kind === 'self' && content.action(a.id).target.kind === 'self' ? order({ type: 'use', actor, action: a.id }) : { kind: 'action', action: a.id }, a.problem, `${a.text} (${COST[a.cost]})`))}
          {stances.map((a) => <button key={a.id} className="btn" aria-pressed={a.toggled!} disabled={a.problem !== null} title={a.problem ?? a.text} onClick={order({ type: 'use', actor, action: a.id })}>{a.name}</button>)}
          {options.spells.length > 0 && <button className="btn" aria-expanded={menu === 'spells'} onClick={() => setMenu(menu === 'spells' ? null : 'spells')}>Spells</button>}
          <button className="btn" aria-expanded={menu === 'more'} onClick={() => setMenu(menu === 'more' ? null : 'more')}>More</button>
          <button className="btn btn-main" onClick={order({ type: 'end-turn', actor })}>End turn</button>
        </div>
      </div>
    </>
  )
}

function Ending({ studio }: { studio: Studio }) {
  const { shown } = studio.session!.snapshot
  const { winner, round } = shown.encounter!
  return (
    <div data-pad="ending" className="panel grid justify-items-center gap-3 px-6 py-4 text-center">
      <h2 className="title text-4xl">{winner === 'heroes' ? 'The heroes win' : winner === 'monsters' ? 'The monsters win' : 'Nobody is left standing'}</h2>
      <p className="text-dim">After {round} {round === 1 ? 'round' : 'rounds'}.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button className="btn btn-main" onClick={() => studio.play()}>Again, new dice</button>
        <button className="btn" onClick={() => studio.play(studio.seed)}>Again, same dice</button>
        {winner === 'heroes' && <><button className="btn" onClick={() => studio.playOn(true)}>Rest, then the next fight</button><button className="btn" onClick={() => studio.playOn(false)}>Next fight, no rest</button></>}
        <button className="btn" onClick={() => studio.edit()}>Back to editing</button>
      </div>
    </div>
  )
}
