// The fight waits: something is about to happen, and somebody of the party can do something about it. What is asked and offered comes from the rules.
import { reactionSetting, type Json, type Question, type ReactionOffer, type Victim } from '@fukuro/rules'
import { Cap, Die, FaceBand, Frame, Glyph, Plank, unitSize } from '@fukuro/ui'
import { useEffect, useRef, type ReactNode } from 'react'
import { goTo } from '../game/book.ts'
import { costOfOffer, MODES, nextMode } from '../game/reacting.ts'
import { content, type Studio } from '../studio.ts'
import { signed } from '../ui/parts.tsx'
import { personOf } from '../ui/people.tsx'
import { FaceOf } from './parts.tsx'

/** So long the window does not listen, in milliseconds: whoever was pressing something else did not mean it. */
const DEAF = 400
const words = (value: Json | undefined): string => (typeof value === 'string' ? value : '')

export function Reacting({ studio, question }: { studio: Studio; question: Question }) {
  const desk = studio.desk!
  const commander = studio.commander!
  const { session } = commander
  const { shown, state } = session.snapshot
  const offers = question.offers!
  const on = offers.find((it) => it.id === desk.chosen) ?? offers[0]!
  const reaction = content.reaction(on.reaction)
  const { mode } = reactionSetting(state, content, on.who, on.reaction)
  const { about } = question
  const cause = words(about['cause'])
  const victims = (about['victims'] ?? []) as unknown as Victim[]
  const since = useRef(performance.now())
  const heard = (act: () => void) => () => { if (performance.now() - since.current >= DEAF) act() }
  useEffect(() => { if (cause) studio.stage?.focus(cause) }, [studio, cause])
  useEffect(() => { commander.consider(on.who); return () => commander.consider(null) }, [commander, on.who])
  // The die takes room where there was none: whatever is chosen stays in the picture.
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { if (desk.chosen) list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [desk.chosen])
  const reply = (id: string) => heard(() => void session.reply(id))
  const later = (to: typeof mode) => session.setReaction(on.who, on.reaction, { mode: to })
  const face = (id: string): ReactNode => (shown.creatures[id] ? <FaceOf studio={studio} person={personOf(shown, id)} /> : null)
  const name = (id: string) => shown.creatures[id]?.name ?? 'Somebody'
  const { type } = studio.pad
  return (
    <><p className="g-paused"><Glyph name="hourglass" size="1.1em" />The fight waits for you</p>
    <div className="g-reacting"><Frame kind="small" role="alertdialog" aria-label={question.prompt}>
      <header><span className="g-reacting-cause">{face(cause)}</span><div><h2>{question.prompt}</h2>{words(about['sub']) && <p>{words(about['sub'])}</p>}{words(about['seen']) && <p className="g-soft">{words(about['seen'])}</p>}</div></header>
      <div className="g-reacting-text" data-ui-scroll>
        {words(about['effect']) && <p>{words(about['effect'])}</p>}
        {victims.some((v) => v.harm > 0 || v.saves !== null) && <ul className="g-victims">{victims.map((v) => <VictimLine key={v.who} victim={v} studio={studio} />)}</ul>}
        <div className="g-offers" ref={list} role="listbox" aria-label="What you can do">
          {offers.map((it, i) => (
            <button type="button" key={it.id} role="option" aria-selected={it === on} className="ui-row g-offer" data-about={it.id} data-first={i === 0 ? '' : undefined} onClick={() => desk.choose(it.id)} onDoubleClick={reply(it.id)}>
              <span className="g-offer-face">{face(it.who)}</span><span className="words"><b>{name(it.who)}: {it.name}</b><span>{it.good}</span><small>Costs: {costOfOffer(it)}</small></span><Odds offer={it} />
            </button>
          ))}
        </div>
      </div>
      {on.roll && <p className="g-reacting-die"><Die faces={on.roll.faces} size={Math.round(3.2 * unitSize())} /><span>{signed(on.roll.bonus)} against {on.roll.goal}<FaceBand faces={on.roll.faces} /></span></p>}
      <div className="g-reacting-answers" data-ui-skip>
        <Plank data-ui-key="a" data-ui-words="Do it" onClick={reply(on.id)}><Cap name="a" type={type} />{reaction.verb ?? 'Do it'}</Plank>
        <Plank data-ui-key="b" data-ui-words="Let it happen" onClick={reply('no')}><Cap name="b" type={type} />Let it happen</Plank>
      </div>
      <div className="g-reacting-later" data-ui-skip>
        <span><Cap name="x" type={type} /><span className="what">From now on, {name(on.who)}, {reaction.name}:</span></span>
        <span className="g-three" role="radiogroup" aria-label="From now on">{MODES.map((it) => <button type="button" role="radio" key={it.id} tabIndex={-1} aria-checked={it.id === mode} data-mode={it.id} onClick={() => later(it.id)}>{it.name}</button>)}</span>
        <button type="button" hidden data-ui-key="x" data-ui-words="From now on" onClick={() => later(nextMode(mode))} />
        <button type="button" className="g-link" tabIndex={-1} data-ui-key="start" data-ui-words="All reactions" onClick={() => { desk.select(on.who); if (goTo(studio, 'hero')) desk.open('reactions', on.reaction) }}><Cap name="start" type={type} />All reactions</button>
      </div>
    </Frame></div></>
  )
}
const Odds = ({ offer: { chance } }: { offer: ReactionOffer }) => <b className="g-offer-odds" data-sure={chance === 100 || undefined} title={chance === null ? 'Nobody can tell' : undefined}>{chance === null ? '?' : chance === 100 ? 'Certain' : `${chance} %`}</b>
function VictimLine({ studio, victim: { who, harm, saves } }: { studio: Studio; victim: Victim }) {
  const { shown } = studio.session!.snapshot
  if (!shown.creatures[who]) return null
  const p = personOf(shown, who)
  const [left, lost] = [Math.max(0, p.hp - harm), Math.min(Math.max(0, p.hp), harm)].map((it) => `${(it! / Math.max(1, p.max)) * 100}%`)
  const falls = harm > 0 && harm >= p.hp
  return <li><span className="g-offer-face"><FaceOf studio={studio} person={p} /></span><b>{p.name}</b><span className="g-harm"><i style={{ width: left }} /><u style={{ left, width: lost }} /></span><span className={falls ? 'g-bad' : 'g-soft'}>{falls ? 'Could fall' : `${p.hp} left now`}</span><small>{saves !== null && `saves ${saves} %`}</small></li>
}
