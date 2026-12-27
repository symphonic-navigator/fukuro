// A conversation: who speaks, what was said, what one can answer, and the die before it falls.
import type { OptionView } from '@fukuro/story'
import { Portrait, uiHeight } from '@fukuro/ui'
import { useEffect, useRef, useState } from 'react'
import type { Studio } from '../studio.ts'
import { turnsOf, type Said, type Tale } from '../story/tale.ts'
import { CoatedDie } from './Dice.tsx'
import { personOf, pictureOf } from './people.tsx'

const percent = (chance: number | undefined) => (chance === undefined ? '' : `${Math.round(chance * 100)}%`)

export function Talk({ studio, tale }: { studio: Studio; tale: Tale }) {
  const { talk, asking } = tale
  const ref = useRef<HTMLDivElement>(null)
  const node = talk ? `${talk.view.dialogue} ${talk.view.node} ${tale.lines.length}` : 'question'
  const [look, setLook] = useState<{ node: string; option: string } | null>(null)
  useEffect(() => {
    const cover = () => studio.cover(0, 0, 60, Math.min(uiHeight() * 0.6, (ref.current?.offsetHeight ?? 0) + 12))
    const watch = new ResizeObserver(cover)
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [studio])
  // Whoever walks here with a controller marks an option without a mouse.
  const { words } = studio.pad
  useEffect(() => {
    const marked = studio.pad.active ? document.querySelector<HTMLElement>('.talk-option[data-pad-on]')?.dataset['option'] : undefined
    if (marked) setLook({ node, option: marked })
  }, [words?.text, studio, node])

  const { game } = tale.now.world
  const voice = talk?.view.voice ? tale.creatureOf(talk.view.voice) : null
  const mine = talk ? tale.creatureOf(talk.speaker) : null
  const shown = voice ?? mine
  const person = shown && game.creatures[shown] ? personOf(game, shown) : null
  const options = talk?.view.options ?? []
  const pointed = look?.node === node ? options.find((o) => o.id === look.option) : undefined
  const about = pointed?.check && pointed.state === 'open' && !tale.busy ? pointed : undefined
  const roller = about ? tale.rollerOf(about) ?? about.check!.roller : null
  const coats = about && roller ? tale.coatsOf(about, roller) : null
  const nameOf = (character: string) => { const id = tale.creatureOf(character); return id ? tale.nameOf(id) : character }

  return (
    <div className="talk no-keys" ref={ref}>
      {coats && about && (
        <div className="talk-die panel" aria-hidden>
          <b>{tale.skillName(about.check!.skill)}{about.check!.dc !== undefined && `, DC ${about.check!.dc}`}</b>
          <span className="text-dim">{nameOf(roller!)} rolls</span>
          <CoatedDie coats={coats} />
        </div>
      )}
      <section className="panel talk-box" aria-label={person ? `Talking with ${person.name}` : 'Conversation'}>
        {person && <div className="talk-face"><Portrait face={person.face} picture={pictureOf(studio, person)} back={person.back} name="" /></div>}
        <h2 className="title text-3xl">{person?.name}</h2>
        {talk && studio.files && <button type="button" className="btn absolute right-2 top-2 min-h-7 px-2 text-sm opacity-60 hover:opacity-100" title="The file with this conversation, at this place" onClick={() => studio.showStory(talk.view.dialogue, talk.view.node)}>Text</button>}
        <Transcript tale={tale} />
        <div className="talk-options" key={node} role="alertdialog" aria-label={asking ? asking.question.text : 'Answers'} data-story="talk">
          {asking
            ? <><p className="font-bold">{asking.question.text}</p>{asking.question.options.map((o, i) => <button key={o.id} type="button" className="talk-option" onClick={() => void tale.answer(o.id)}><Number at={i} /><span>{o.text}</span></button>)}</>
            : options.map((option, i) => (
              <Option key={option.id} studio={studio} tale={tale} option={option} at={i} nameOf={nameOf} onLook={(on) => setLook(on ? { node, option: option.id } : null)} />
            ))}
        </div>
      </section>
    </div>
  )
}
const Number = ({ at }: { at: number }) => <i className="talk-number">{at < 10 ? (at + 1) % 10 : ''}</i>

function Option({ studio, tale, option, at, nameOf, onLook }: { studio: Studio; tale: Tale; option: OptionView; at: number; nameOf: (character: string) => string; onLook: (on: boolean) => void }) {
  const { check } = option
  const locked = option.state === 'locked'
  const rollers = check && !locked ? tale.rollers(check) : []
  const roller = tale.rollerOf(option) ?? check?.roller
  const chosen = rollers.find((r) => r.roller === roller) ?? rollers[0]
  const plain = option.id === 'continue' || option.id === 'leave'
  return (
    <div className="talk-line" onPointerEnter={(e) => { if (e.pointerType !== 'touch') onLook(true) }} onPointerLeave={() => onLook(false)} onFocus={() => onLook(true)}>
      <button type="button" className="talk-option" data-option={option.id} data-plain={plain || undefined} aria-disabled={locked || tale.busy || undefined} title={locked ? option.because ?? 'Not possible now' : option.text} onClick={() => void tale.choose(option)}>
        <Number at={at} />
        <span>
          {check && <b className="talk-check">{tale.skillName(check.skill)} </b>}
          {option.label && <b className="talk-label">{option.label} </b>}
          {option.text}
          {locked && option.because && <small className="block text-[#ff9d8c]">{option.because}</small>}
        </span>
        {chosen?.chance !== undefined && <b className="talk-chance">{percent(chosen.chance)}</b>}
      </button>
      {rollers.length > 1 && (
        <span className="talk-rollers" role="group" aria-label="Who rolls">
          {rollers.map((r) => {
            const id = tale.creatureOf(r.roller)
            const person = id ? personOf(tale.now.world.game, id) : null
            return person && (
              <button key={r.roller} type="button" aria-pressed={r.roller === roller} disabled={r.because !== undefined} title={`${nameOf(r.roller)}: ${r.because ?? percent(r.chance)}`} onClick={() => tale.setRoller(option, r.roller)}>
                <Portrait face={person.face} picture={pictureOf(studio, person)} back={person.back} name="" />
              </button>
            )
          })}
        </span>
      )}
    </div>
  )
}
/** Whoever goes on talking is named once, and all of it stands beside the name. What nobody says stands alone, in italics. */
function Transcript({ tale }: { tale: Tale }) {
  const lines: Said[] = tale.lines
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  // How much lies below the edge. A few pixels are only the space under the last line.
  const look = () => { const it = ref.current; setMore(it !== null && it.scrollHeight - it.scrollTop - it.clientHeight > 8) }
  useEffect(() => {
    // One line of what was read stays in sight.
    tale.readOn = more ? () => { const it = ref.current!; it.scrollBy({ top: it.clientHeight - 50 }) } : null
    return () => { tale.readOn = null }
  }, [tale, more])
  const known = useRef(0)
  useEffect(() => {
    const fresh = lines[known.current]?.id
    known.current = lines.length
    // Down to the newest, but never past its beginning. Another size of the window or the letters moves it again.
    const show = () => {
      const it = ref.current!
      const first = it.querySelector<HTMLElement>(`[data-line="${fresh}"]`)
      it.scrollTop = Math.min(it.scrollHeight, first ? first.offsetTop - 12 : Infinity)
      look()
    }
    show()
    const watch = new ResizeObserver(show)
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [lines.length])
  return (
    <div className="talk-text">
      <div className="talk-said" ref={ref} role="log" aria-live="polite" onScroll={look}>
        {turnsOf(lines).map(([first, ...more]) => (
          <div key={first.id} className="talk-turn" data-kind={first.kind} data-good={first.good}>
            {first.kind !== 'aside' && <b>{first.name}</b>}
            <div>{[first, ...more].map((line) => <p key={line.id} data-line={line.id}>{line.text}</p>)}</div>
          </div>
        ))}
      </div>
      {more && <button type="button" className="talk-more" title="There is more to read (Space)" onClick={() => tale.readOn?.()}><span>More ▾</span></button>}
    </div>
  )
}
