// What is always on the screen: our pieces, or those of the game in their place. Where they stand can be said in interface/layout.yaml.
import { PLACES, type BarPlace } from '@fukuro/crpg'
import type { Part } from '@fukuro/game'
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import BANNER from '../parts/banner.tsx'
import BAR from '../parts/bar.tsx'
import DREAM from '../parts/dream.tsx'
import LOG from '../parts/log.tsx'
import MINIMAP from '../parts/minimap.tsx'
import MOMENT from '../parts/moment.tsx'
import NEWS from '../parts/news.tsx'
import PARTY from '../parts/party.tsx'
import QUEST from '../parts/quest.tsx'
import SCORE from '../parts/score.tsx'
import TURNS from '../parts/turns.tsx'
import { STRIP } from '../game/desk.ts'
import { byFinger } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import { AbilityFacts } from '../ui/ability.tsx'
import { CoatedDie, SureChance } from '../ui/Dice.tsx'
import { untilWhen } from './facts.ts'
import { fitCard } from './fit-card.ts'
import { PartPage, type PartPageProps } from './PartPage.tsx'
import { Openings, TeamLines } from './Hint.tsx'
import { Belt } from './Slots.tsx'

const OURS = { party: PARTY, turns: TURNS, quest: QUEST, minimap: MINIMAP, bar: BAR, log: LOG, news: NEWS, moment: MOMENT, banner: BANNER, score: SCORE, dream: DREAM } as unknown as Record<PieceName, Part>
type PieceName = 'party' | 'turns' | 'quest' | 'minimap' | 'bar' | 'log' | 'news' | 'moment' | 'banner' | 'score' | 'dream'
export function Piece({ studio, name, ...more }: { studio: Studio; name: PieceName } & Pick<PartPageProps, 'picked' | 'host'>) {
  const own = studio.parts.find((it) => it.id === name)
  const piece = (part: Part, instead: ReactNode) => <PartPage studio={studio} id={studio.desk?.selected ?? ''} part={part} instead={instead} {...more} />
  const usual = piece(OURS[name], <></>)
  return own ? piece(own, usual) : usual
}

const keyOf = ({ slot, i }: BarPlace): string => (i === undefined ? `${slot}` : `${slot}:${i}`)
const placeIn = (key: string): BarPlace => { const [slot, i] = key.split(':').map(Number); return i === undefined ? { slot: slot! } : { slot: slot!, i } }
/** The action bar, and beside it what is known about the place that the mouse or the light is on. */
export function ActionBar({ studio }: { studio: Studio }) {
  const desk = studio.desk!
  const commander = studio.commander!
  const finger = byFinger()
  // The place under the mouse is known to the desk: the ground shows whom a charge could reach.
  const setPointed = (at: BarPlace | null) => desk.lookAt(at)
  useEffect(() => () => desk.lookAt(null), [desk])
  const id = desk.selected!
  const mine = desk.onTheRoad || commander.actor === id
  const at = studio.pad.active ? desk.light : desk.over
  const about = at && desk.page === null ? desk.abilityAt(at) : null
  const cell = at && about ? desk.cells(id)[at.slot] ?? null : null
  const group = cell?.group && at!.i === undefined && desk.opened === null ? cell.all.length : 0
  // Whom one had in mind before: how this would do against them.
  const against = about && mine && !desk.onTheRoad ? commander.eyed : null
  const would = against && commander.tryOut(about!)
  const card = useRef<HTMLDivElement>(null)
  // What it says changes with every step and every target.
  useLayoutEffect(() => { if (card.current) fitCard(card.current) })
  return (
    <>
      <Piece studio={studio} name="bar" picked={{ chosen: at && keyOf(at), choose: (key) => setPointed(key === null ? null : placeIn(key)) }} host={{ belt: () => <Belt studio={studio} id={id} mine={mine} onLook={setPointed} /> }} />
      {about && at && (
        <div ref={card} className="g-slot-facts" data-left={at.slot % PLACES > 5 || at.slot >= STRIP || undefined} data-would={would !== null && would !== undefined || undefined}><AbilityFacts ability={about} state={studio.session!.snapshot.state} id={id}>{about.on !== null && group === 0 && <p className={about.on ? 'g-good' : 'g-soft'}>{untilWhen(about, studio.session!.content, { road: desk.onTheRoad, pad: studio.pad.active, finger })}</p>}{finger && (at.i !== undefined && about.on === null ? <p className="g-soft">Push up: always in front of this group.</p> : group === 0 && desk.canLock(about) && <p className="g-soft">Push up: on until you switch it off.</p>)}{mine && !desk.onTheRoad && <Openings studio={studio} who={commander.openingsOfUsing(about)} />}{group > 0 && <p className="g-soft">In a group of {group}.</p>}</AbilityFacts>
          {would && <div className="g-dry-run"><p><span className="g-soft">Against</span> <b>{studio.session!.snapshot.shown.creatures[against!]?.name}</b></p>
            {would.problem && <p className="g-bad">{would.problem.charAt(0).toUpperCase() + would.problem.slice(1)}</p>}
            {would.chance !== undefined && (would.coats ? <CoatedDie coats={would.coats} chance={would.chance} /> : <SureChance chance={would.chance} />)}
            {would.lines.map((line, i) => <p key={i} className="g-soft">{line}</p>)}
            <Openings studio={studio} who={would.openings} />
            {would.team && <TeamLines team={would.team} />}
            {would.warning && <p className="g-bad">{would.warning}</p>}
          </div>}
        </div>
      )}
    </>
  )
}
