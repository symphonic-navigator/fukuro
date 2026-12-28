/** @jsxImportSource @fukuro/game */
// A conversation: who speaks, what was said, what one can answer, and the die before it falls.
import { definePart, type Answer, type PartProps } from '@fukuro/game'
import { Answers, Die, Face, Frame, Reading, Row } from '@fukuro/game/ui'

/** Whoever goes on talking is named once, and all of it stands beside the name. What nobody says stands alone, in italics. */
function Talk({ data: { moment, speaker, turns, count, question, answers, busy }, orders, chosen, choose }: PartProps<'talk'>) {
  const about = busy ? undefined : answers.find((it) => it.id === chosen && it.odds)
  return (
    <>
      {about && <Card of={about} />}
      {speaker && <div className="g-speakers"><div data-on={speaker.speaks || undefined}><Face id={speaker.id} framed /><b>{speaker.name}</b></div></div>}
      <div className="g-talking">
        <Reading count={count} orders={orders}>
          {turns.map((it) => (
            <div key={it.id} className="g-line" data-kind={it.kind} data-good={it.good ?? undefined}>
              {it.name !== null && <b>{it.name}</b>}
              <div>{it.lines.map((line) => <p key={line.id} data-line={line.id}>{line.text}</p>)}</div>
            </div>
          ))}
        </Reading>
        <Answers key={moment} name={question?.text ?? 'Answers'}>
          {question && <p><b>{question.text}</b></p>}
          {question?.options.map((it, i) => <Row key={it.id} onClick={() => orders.answer(it.id)}><Number at={i} /><span className="words">{it.text}</span></Row>)}
          {answers.map((it, i) => <Option key={it.id} of={it} at={i} busy={busy} orders={orders} onLook={(on) => choose(on ? it.id : null)} />)}
        </Answers>
      </div>
    </>
  )
}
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

function Option({ of: { id, text, skill, label, locked, because, plain, chance, rollers }, at, busy, orders, onLook }: { of: Answer; at: number; busy: boolean; orders: PartProps<'talk'>['orders']; onLook: (on: boolean) => void }) {
  return (
    <div className="g-option" onPointerEnter={(e) => { if (e.pointerType !== 'touch') onLook(true) }} onPointerLeave={() => onLook(false)} onFocus={() => onLook(true)}>
      <Row data-option={id} data-plain={plain || undefined} aria-disabled={locked || busy || undefined} title={locked ? because ?? 'Not possible now' : text} onClick={() => orders.say(id)}>
        <Number at={at} />
        <span className="words">
          {skill && <b className="check">{skill} </b>}
          {label && <b className="g-soft">{label} </b>}
          {text}
          {because && <small className="g-bad">{because}</small>}
        </span>
        {chance && <b className="chance">{chance}</b>}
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
