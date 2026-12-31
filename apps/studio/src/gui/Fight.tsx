// The fight on the screen: the order of turns, whoever is selected with their belt of skills, the card of whom one aims at, questions, log and numbers.
import { onTheWay, sideName } from '@fukuro/crpg'
import { currentActor } from '@fukuro/rules'
import { Effects } from '@fukuro/game/ui'
import { Cap, Die, Frame, Glyph, Heading, Plank, uiHeight, uiWidth, unitSize } from '@fukuro/ui'
import { useEffect } from 'react'
import { goTo, openChapter } from '../game/book.ts'
import type { Studio } from '../studio.ts'
import { Unaware } from './Meeting.tsx'
import { Aims, FightMarks } from '../ui/Directed.tsx'
import { personOf } from '../ui/people.tsx'
import { content } from '../studio.ts'
import { LookClosely } from './LookClosely.tsx'
import { Book } from './Book.tsx'
import { Asking } from './News.tsx'
import { AimCard, PointerHint } from './Hint.tsx'
import { leanIn } from './look.ts'
import { FaceOf, Foot } from './parts.tsx'
import { ActionBar, Piece } from './Pieces.tsx'
import { Reacting } from './Reacting.tsx'
import { Side } from './Side.tsx'
import { Wheels } from './Wheels.tsx'
import { TaleEnding } from './World.tsx'
import { Overture } from './Meeting.tsx'

export function Fight({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const { session } = commander
  const { shown, question, busy } = session.snapshot
  const { side } = studio
  const desk = studio.desk!
  const encounter = shown.encounter!
  const over = encounter.winner !== null && !busy
  const writing = session.score.open
  const open = openChapter(studio) !== null
  // A question about reactions waits while its settings are open.
  const reacting = Boolean(question?.offers) && !open
  const begins = studio.overture.now !== null
  useEffect(() => {
    const cover = () => {
      const u = unitSize()
      const top = studio.leave ? 0 : 60
      const tight = document.documentElement.dataset['room']?.includes('tight')
      // The window with the question stands on the right, and on a phone at the bottom.
      if (reacting) return studio.cover(0, tight ? 0 : 33 * u, top + 6 * u, tight ? uiHeight() * 0.68 : 4 * u)
      studio.cover(0, uiWidth() < 900 || !side ? 0 : 27 * u, writing ? top + (4 + 3.55 * session.score.voices.length) * u : top + (uiHeight() <= 500 ? 4 : 6) * u, writing ? 120 : begins ? 20 * u : (uiHeight() <= 500 ? 6 : 11) * u)
    }
    cover()
    // The paper takes room at the top; whoever acts comes out from under it.
    if (writing && commander.actor) studio.stage?.focus(commander.actor)
    addEventListener('resize', cover)
    return () => removeEventListener('resize', cover)
  }, [studio, side, writing, reacting, begins, session.score.voices.length])
  const hint = commander.hint()
  const at = commander.hit?.actor ?? null
  const card = hint !== null && at !== null && !over && !open && !desk.bestiary.looking
  const { complaint } = desk
  useEffect(() => {
    if (!complaint) return
    const timer = setTimeout(() => { desk.complaint = null; studio.say(studio.notice?.text ?? null, studio.notice?.bad) }, 3500)
    return () => clearTimeout(timer)
  }, [complaint, desk, studio])
  return (
    <div className="g-fight contents" data-reacting={reacting || undefined}>
      {writing && !session.score.playing && <div className="g-written-dream" aria-hidden />}
      {(!studio.overture.now || studio.overture.now.dice) && <Piece studio={studio} name={writing ? 'score' : 'turns'} />}
      {studio.overture.now && <Overture studio={studio} />}
      {!over && <Aims studio={studio} />}
      {!over && !open && shown.encounter?.surprise && <Unaware studio={studio} />}
      {studio.tale && !over && <FightMarks studio={studio} tale={studio.tale} />}
      <Side studio={studio} />
      {card && side === null && <AimCard studio={studio} hint={hint} id={at} />}
      {!over && !open && <><Foot studio={studio} />{!reacting && !studio.overture.now && <Deck studio={studio} />}</>}
      {!over && <Book studio={studio} />}
      {!over && !open && <LookClosely studio={studio} />}
      <PointerHint studio={studio} hint={(card && side === null) || open || desk.bestiary.looking ? null : hint} />
      <Wheels studio={studio} />
      <EndRing studio={studio} />
      {reacting && <Reacting key={question!.id} studio={studio} question={question!} />}
      <Asking>
        {question && !question.offers && (
          <Frame kind="small" role="alertdialog" aria-label="Question" className="g-ask">
            <div className="die">{typeof question.about['natural'] === 'number' && <Die value={question.about['natural']} size={Math.round(5 * unitSize())} />}<p className="words"><b>{question.prompt}</b>{typeof question.about['chance'] === 'number' && <><br />{question.about['chance']}% to hit</>}</p></div>
            <div className="to">
              {question.options.map((o) => <Plank key={o.id} onClick={() => void session.reply(o.id)}>{o.label}</Plank>)}
              {question.options.some((o) => o.id === 'yes') && <><button type="button" className="btn" title="Do not ask again" onClick={() => void session.reply('yes', true)}>Always</button><button type="button" className="btn" title="Do not ask again" onClick={() => void session.reply('no', true)}>Never</button></>}
            </div>
          </Frame>
        )}
        {over && (studio.tale ? <TaleEnding studio={studio} tale={studio.tale} /> : <Ending studio={studio} />)}
      </Asking>
    </div>
  )
}

/** While Y is held a ring closes, and only then the turn is over. Letting go before that does nothing of the kind. */
function EndRing({ studio: { pad } }: { studio: Studio }) {
  const ends = pad.holding === 'y' ? pad.hints.find((h) => h.hold && h.controls.includes('y') && h.words === 'End turn') : undefined
  if (!ends) return null
  return <div className="g-end-ring" role="status"><svg viewBox="0 0 44 44" aria-hidden><circle cx="22" cy="22" r="19" /><circle cx="22" cy="22" r="19" pathLength="1" /></svg><Cap name="y" type={pad.type} always /><b>End turn</b></div>
}
/** The bottom of the fight: the others, whoever is selected and what is left of their turn, their skills, and the end of the turn. */
function Deck({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const desk = studio.desk!
  const { session, options, actor } = commander
  const { state, shown, busy } = session.snapshot
  const { score } = session
  const { selected } = desk
  if (!selected || !state.creatures[selected]) return null
  const person = personOf(shown, selected)
  const mine = actor === selected
  const current = shown.encounter ? currentActor(shown.encounter) : null
  const target = commander.aimsAt(selected)
  const far = studio.tale && session.runs && !mine && current && desk.party.includes(current) && onTheWay(state, current, content)
  return (
    <div className="g-deck">
      {!score.open && desk.party.length > 1 && <Piece studio={studio} name="party" />}
      <button type="button" className="g-acting" tabIndex={-1} data-person={selected} data-aimed={target || undefined} title={target ? `Aim at ${person.name}` : 'Numbers, gear and skills'} onClick={() => { if (target) commander.clickOn(selected); else studio.stage?.focus(selected) }} onDoubleClick={() => { if (!target) goTo(studio, 'hero') }}><Effects of={person.effects} /><Frame kind="small" as="span" lean={leanIn(studio, selected)}><FaceOf studio={studio} person={person} /></Frame></button>
      <ActionBar studio={studio} />
      <div className="g-ends">
        {mine && options?.work && options.work.of > 1 && <button type="button" className="btn" title="What you have done so far is lost" onClick={() => commander.order({ type: 'let-go', actor: selected })}>Break it off</button>}
        {mine && options?.standUp === null && <button type="button" className="btn" title={commander.openingWords(commander.openingsOf({ type: 'stand-up', actor: selected })) ?? (options.standUpCost === 'free' ? 'Free action' : 'Move action')} onClick={() => commander.order({ type: 'stand-up', actor: selected })}>Stand up{commander.openingsOf({ type: 'stand-up', actor: selected }).length > 0 && <small className="g-bad">{commander.openingWords(commander.openingsOf({ type: 'stand-up', actor: selected }))}</small>}</button>}
        {far && <button type="button" className="btn" title="Heroes who are far away run to the fight by themselves. Stop that, and lead them yourself." onClick={() => session.setRuns(false)}>Lead them myself</button>}
        {studio.tale && !session.runs && <button type="button" className="btn" title="Heroes who are far away run to the fight by themselves" onClick={() => session.setRuns(true)}>Let them run</button>}
        {shown.encounter?.surprise && <b className="g-surprise" title="Whoever knew of the fight has one standard or move action before the others notice">Surprise round<small>One action each</small></b>}
        {!score.open && (score.gathering || score.apart) && <button type="button" className="btn g-gather" data-not={score.gathering === null || undefined} title={score.apart ?? 'Wait for the last of you, and act together from then on (T)'} onClick={() => score.meet(true)}><Glyph name="hourglass" size="1.1em" />Gather</button>}
        {score.open && !score.playing ? <Plank data-ui-calm className="g-play" data-holding={studio.pad.holding === 'y' || undefined} disabled={!score.ready} onClick={() => void score.play()}>Play</Plank> : actor ? <Plank data-ui-skip onClick={() => commander.endTurn()}>{commander.attacksLeft?.asks ? 'End it anyway' : 'End turn'}</Plank> : busy && <Plank onClick={() => session.skip()}>Skip</Plank>}
      </div>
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
