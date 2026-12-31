/** @jsxImportSource @fukuro/game */
// A conversation: who speaks, what was said, what one can answer, and the die before it falls.
import { definePart, type Answer, type PartProps, type Reaction, type RollAhead, type RollHelp } from '@fukuro/game'
import { Answers, Cap, Die, Face, FaceBand, Frame, Glyph, Plank, Reading, RollQuestion, Row, Scale, Speaker, toneOf } from '@fukuro/game/ui'

/** Whoever goes on talking is named once, and all of it stands beside the name. What nobody says stands alone, in italics. */
function Talk({ data: { moment, speaker, reactions, turns, count, question, answers, busy, roll }, orders, chosen, choose }: PartProps<'talk'>) {
  if (roll) return <Rolling key={roll.failed ? 'again' : 'first'} of={roll} orders={orders} chosen={chosen} choose={choose} />
  const about = busy ? undefined : answers.find((it) => it.id === chosen && it.odds)
  return (
    <>
      {about && <Card of={about} />}
      {reactions.length > 0 && <div className="g-reactions" aria-live="polite">{reactions.map((it) => <Reacted key={`${moment} ${it.name}`} of={it} />)}</div>}
      {speaker && <div className="g-speakers"><div data-on={speaker.speaks || undefined}><Speaker id={speaker.id} /><b>{speaker.name}</b>{speaker.regards.map((it) => <span key={it.id} className="g-regard" title={it.name}>{it.step && <em data-tone={toneOf(it.good)}>{it.step}</em>}<Scale of={it} /></span>)}</div></div>}
      <div className="g-talking">
        <Reading count={count} orders={orders}>
          {turns.map((it) => (
            <div key={it.id} className="g-line" data-kind={it.kind} data-good={it.good ?? undefined}>
              {it.name !== null && <b>{it.name}</b>}
              <div>{it.lines.map((line) => <p key={line.id} data-line={line.id} data-done={line.deed}>{line.text}</p>)}</div>
            </div>
          ))}
        </Reading>
        <Answers key={moment} name={question?.text ?? 'Answers'}>
          {question && <p className={turns.length > 0 ? undefined : 'g-lone'}><b>{question.text}</b></p>}
          {question?.options.map((it, i) => <Row key={it.id} onClick={() => orders.answer(it.id)}><Number at={i} /><span className="words">{it.text}</span></Row>)}
          {answers.map((it, i) => <Option key={it.id} of={it} at={i} busy={busy} orders={orders} onLook={(on) => choose(on ? it.id : null)} />)}
        </Answers>
      </div>
    </>
  )
}
/** What the last answer has done to somebody. */
const Reacted = ({ of: { id, name, lines, deeds } }: { of: Reaction }) => (
  <Frame kind="small" className="g-reacted">
    {id !== null && <Face id={id} />}
    <div>
      {lines.map((it, i) => (
        <div key={i} data-tone={toneOf(it.good)}>
          <p>{(i === 0 || it.by === null) && <b>{name}</b>} <span>{it.text}</span>{it.by !== null && <b className="by">{it.by}</b>}{it.now?.step && <small className="g-soft">{it.now.step}</small>}</p>
          {it.now && <Scale of={it.now} was={it.was} good={it.good} />}
        </div>
      ))}
      {deeds.length > 0 && <small className="g-deeds">{deeds.map((it) => <span key={it.name} data-tone={toneOf(it.good)}>{it.name}</span>)}</small>}
    </div>
  </Frame>
)
/** The die, and what it is about. */
const Card = ({ of: { id, skill, odds } }: { of: Answer }) => (
  <Frame kind="small" className="g-odds-card" aria-hidden>
    <b>{skill}{odds!.goal !== null && `, DC ${odds!.goal}`}</b>
    <span className="g-soft">{odds!.roller} rolls</span>
    <Die of={id} />
    {(odds!.twenty || odds!.one) && <span className="extremes">{odds!.twenty && <b>20 critical success</b>}{odds!.one && <b className="g-bad">1 critical failure</b>}</span>}
  </Frame>
)
const Number = ({ at }: { at: number }) => <i className="number">{at < 10 ? (at + 1) % 10 : ''}</i>

// ---- before a roll, and after one that went wrong ----

function Rolling({ of: { answer, text, skill, failed, roller, rollers, goal, bonus, chance, faces, minds, because, helps, parts, points, quick, refused }, orders, chosen, choose }: { of: RollAhead } & Pick<PartProps<'talk'>, 'orders' | 'chosen' | 'choose'>) {
  const about = helps.find((it) => it.id === chosen) ?? helps[0]
  const able = rollers.filter((r) => r.because === null)
  const turn = (by: 1 | -1) => { const at = able.findIndex((r) => r.id === roller.id); const next = able[(at + by + able.length) % able.length]; if (next) orders.hand(answer, next.id) }
  return (
    <RollQuestion name={failed ? `${failed.word}. Roll again?` : `Before the roll: ${skill}`}>
      <div className="g-rolling-odds" data-ui-skip>
        <div className="g-rollers" role="group" aria-label="Who rolls">
          {able.length > 1 && <button type="button" hidden data-ui-key="lt" data-ui-words="Who rolls" onClick={() => turn(-1)} />}
          {rollers.length > 0
            ? rollers.map((r) => <button key={r.id} type="button" tabIndex={-1} aria-pressed={r.chosen} disabled={r.because !== null} title={`${r.name}: ${r.because ?? r.chance}`} onClick={() => orders.hand(answer, r.id)}><Face id={r.who} /></button>)
            : roller.who && <button type="button" tabIndex={-1} aria-pressed onClick={() => {}}><Face id={roller.who} /></button>}
          {able.length > 1 && <button type="button" hidden data-ui-key="rt" data-ui-words="" onClick={() => turn(1)} />}
        </div>
        <b>{roller.name} rolls</b>
        {faces && <span className="g-rolling-die"><Die of={answer} /></span>}
        {chance && <span className="g-rolling-chance" data-none={chance === '0%' || undefined}>{chance}</span>}
        {bonus && <span className="g-soft">{bonus}{goal !== null && ` against ${goal}`}</span>}
      </div>
      <div className="g-rolling-help">
        <header>
          <h2>{failed ? <><span className="g-bad">{failed.word}.</span> Once more?</> : skill}</h2>
          <p className="g-soft">{failed ? `${failed.sum}. The next roll counts, even if it is worse.` : text}</p>
        </header>
        {minds && helps.some((it) => it.noticed) && <p className="g-rolling-minds"><Glyph name="eye" size="1.2em" />{minds} notices what is marked like this.</p>}
        <div className="g-helps" data-ui-group="helps">
          {helps.length === 0 && <p className="g-soft">{because ?? 'Nothing more that helps.'}</p>}
          {helps.map((it) => <Help key={it.id} of={it} onLook={() => choose(it.id)} onClick={() => { choose(it.id); orders.help(it.id) }} />)}
        </div>
        {refused ? <p className="g-bad" role="status">{refused}</p> : about && <p className="g-rolling-told">{about.text}{about.same.length > 0 && <span className="g-soft"> {about.same.join(' and ')} could do the same.</span>}{about.weaker.length > 0 && <span className="g-soft"> Left out, because only the strongest counts: {about.weaker.join(', ')}.</span>}</p>}
        {bonus && <p className="g-rolling-parts g-soft"><b>{bonus} is</b> {parts.length === 0 && 'nothing yet'}{parts.map((p, i) => <span key={i}>{i > 0 && ', '}<span data-instead={!p.counts || undefined} title={p.counts ? undefined : 'Something stronger of the same kind counts instead'}>{p.name} {p.value}</span>{p.free && <span className="g-good"> for free</span>}</span>)}</p>}
        <div className="g-rolling-answers">
          <Plank data-first data-ui-key="x" data-ui-words={failed ? 'Roll again' : 'Roll'} data-deed={failed ? 'Roll again' : 'Roll'} onClick={() => orders.throw()}><Cap name="x" />{failed ? <>Roll again{points && <><Points of={points} spend /><small className="g-spends">for 1 of {points.left} {points.name.toLowerCase()}</small></>}</> : 'Roll'}</Plank>
          <Plank data-ui-key="b" data-ui-words={failed ? 'Let it stand' : 'Back'} data-deed={failed ? 'Let it stand' : 'Back'} onClick={() => orders.back()}><Cap name="b" />{failed ? 'Let it stand' : 'Say something else'}</Plank>
          {quick && <Plank data-ui-key="y" data-ui-words={quick === 'none' ? 'Take none' : 'Best odds'} data-deed={quick === 'none' ? 'Take none' : 'Best odds'} onClick={() => orders.helpBest()}><Cap name="y" />{quick === 'none' ? 'Take none' : minds ? 'Quiet odds' : 'Best odds'}</Plank>}
          {!failed && points && <span className="g-rolling-spare g-soft" ><Points of={points} />{points.left > 0 ? `${points.left} ${points.name.toLowerCase()}: roll again if it goes wrong` : `No ${points.name.toLowerCase()} left`}</span>}
        </div>
      </div>
    </RollQuestion>
  )
}
/** One help: who, what, for how long, what it costs, and what it is worth. */
const Help = ({ of: { id, name, who, by, gain, lasts, price, cost, left, on, spent, worth, idle, noticed, drawback }, onLook, onClick }: { of: RollHelp; onLook: () => void; onClick: () => void }) => (
  <Row role="switch" aria-checked={on} aria-disabled={spent || undefined} data-deed={spent ? '' : on ? 'Off' : 'On'} title={spent ? `${name}: has helped before, and still does` : `${name}: ${by}`} data-option={id} className="g-help" onPointerEnter={onLook} onFocus={onLook} onClick={onClick}>
    <i className="g-help-tick" aria-hidden />
    <span className="g-help-face">{who ? <Face id={who} /> : <Glyph name="potion" size="1.7em" />}</span>
    <span className="words"><b>{name}{noticed && <Glyph name="eye" size="1em" title="Would be noticed" />}{drawback && <Glyph name="skull" size="1em" title="Has a bad side as well" />}</b><small>{[by, gain, lasts].filter(Boolean).join(', ')}</small></span>
    <span className="g-help-price" data-cost={cost} title={cost === 'used' ? 'Gone for good' : cost === 'rest' ? 'Comes back after a rest' : undefined}>{cost === 'free' ? 'Free' : price}{left !== null && (left > 5 ? <small>{left} left</small> : <span>{Array.from({ length: left }, (_, i) => <i key={i} data-goes={(on && i === left - 1) || undefined} />)}</span>)}</span>
    {worth && <b className="g-help-worth" data-none={idle || undefined}>{spent ? 'Still helps' : idle ? on ? 'Not needed' : 'Not enough alone' : worth}</b>}
  </Row>
)
const Points = ({ of: { name, left, most }, spend = false }: { of: NonNullable<RollAhead['points']>; spend?: boolean }) => <span className="g-help-points" role="img" aria-label={`${left} of ${most} ${name.toLowerCase()}`}>{Array.from({ length: Math.max(most, left) }, (_, i) => <i key={i} data-full={i < left || undefined} data-goes={(spend && i === left - 1) || undefined} />)}</span>

function Option({ of: { id, text, skill, label, locked, because, plain, deed, chance, best, by, minded, rollers }, at, busy, orders, onLook }: { of: Answer; at: number; busy: boolean; orders: PartProps<'talk'>['orders']; onLook: (on: boolean) => void }) {
  return (
    <div className="g-option" onPointerEnter={(e) => { if (e.pointerType !== 'touch') onLook(true) }} onPointerLeave={() => onLook(false)} onFocus={() => onLook(true)}>
      <Row data-option={id} data-plain={plain || undefined} aria-disabled={locked || busy || undefined} title={locked ? because ?? 'Not possible now' : text} onClick={() => orders.say(id)}>
        <Number at={at} />
        <span className="words">
          {skill && <b className="check">{skill} </b>}
          {label && <b className="g-soft">{label} </b>}
          {deed ? <i>{text}</i> : text}
          {because && <small className="g-bad">{because}</small>}
          {by && <small className="by">{by.name} rolls{by.bonus && `, ${by.bonus}`}</small>}
        </span>
        {minded.length > 0 && <span className="g-minded">{minded.map((it, i) => { const words = `${it.name}: ${it.what}, ${it.good === null ? 'changes' : it.good ? 'for the better' : 'for the worse'}`; return <span key={i} role="img" aria-label={words} title={words} data-tone={toneOf(it.good)}><Face id={it.id} /><svg viewBox="0 0 12 12" aria-hidden><path d={it.good === false ? 'M6 10.5 1.5 4h9Z' : 'M6 1.5 10.5 8h-9Z'} /></svg></span> })}</span>}
        {chance && <b className="chance">{chance}{best && <small> up to {best}</small>}</b>}
      </Row>
      {rollers.length > 0 && (
        <span className="g-rollers" role="group" aria-label="Who rolls">
          {rollers.map((r) => <button key={r.id} type="button" aria-pressed={r.chosen} disabled={r.because !== null} title={`${r.name}: ${r.because ?? r.chance}`} onClick={() => orders.hand(id, r.id)}><Face id={r.who} /></button>)}
        </span>
      )}
    </div>
  )
}
export default definePart({ id: 'talk', doc: 'A conversation: what was said, and what one can answer.', show: Talk })
