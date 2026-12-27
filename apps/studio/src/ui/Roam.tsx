// Between the fights: the party walks around, talks, and has a look at things.
import { Glyph, PartyCard, toUi, uiHeight } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import type { Studio } from '../studio.ts'
import { FORMATIONS, nameOfObject } from '@fukuro/crpg'
import { USE_WORDS, type Tale } from '../story/tale.ts'
import { PlaceMarks } from './Directed.tsx'
import { CompanyWindow, NightOver } from './Company.tsx'
import { DiceTray } from './Dice.tsx'
import { FightWheel } from './FightWheel.tsx'
import { GoodsWindow } from './Goods.tsx'
import { HeldItem } from './item.tsx'
import { HeroWindow } from './HeroWindow.tsx'
import { Journal, Objectives } from './Journal.tsx'
import { MapWindow as PlayerMap } from './PlayerMap.tsx'
import { QuestPointer } from './QuestPointer.tsx'
import { PadBar } from './PadBar.tsx'
import { healthColor, personOf, pictureOf } from './people.tsx'
import { PointerHint } from './Play.tsx'
import { Talk } from './Talk.tsx'
import './story.css'

export function Roam({ studio, tale }: { studio: Studio; tale: Tale }) {
  const desk = studio.desk!
  const talking = tale.talk !== null || tale.asking !== null
  const { showing } = tale
  useEffect(() => {
    if (talking) return
    const cover = () => (showing ? studio.cover(0, 0, 0, 0) : uiHeight() <= 500 ? studio.cover(60, 0, 8, 56) : studio.cover(0, 0, studio.leave ? 16 : 60, 150))
    cover()
    addEventListener('resize', cover)
    return () => removeEventListener('resize', cover)
  }, [studio, talking, showing])
  // The picture for the map is there when somebody opens it.
  const { scene } = tale.game.world
  useEffect(() => { void studio.sheets(scene) }, [studio, scene])
  const complaint = tale.complaint ?? desk.complaint
  useEffect(() => {
    if (!complaint) return
    const timer = setTimeout(() => { desk.complaint = null; tale.calm() }, 4500)
    return () => clearTimeout(timer)
  }, [complaint, desk, tale])
  if (showing) return <Curtain studio={studio} tale={tale} />
  return (
    <>
      {!talking && !tale.goods && !tale.map && !tale.company && !tale.night && <><PlaceMarks studio={studio} tale={tale} /><Marks studio={studio} tale={tale} />{!tale.journalOpen && !desk.page && <QuestPointer studio={studio} tale={tale} />}</>}
      {!talking && !tale.journalOpen && !tale.goods && !tale.map && !tale.company && !tale.night && !desk.page && <Tracker tale={tale} />}
      <NewsList tale={tale} />
      {desk.page && !talking && <HeroWindow studio={studio} />}
      <HeldItem desk={desk} />
      {tale.journalOpen && <Journal tale={tale} />}
      {tale.goods && <GoodsWindow studio={studio} goods={tale.goods} />}
      {tale.map && <PlayerMap studio={studio} tale={tale} map={tale.map} />}
      {tale.company && <CompanyWindow studio={studio} tale={tale} />}
      {tale.night && <NightOver studio={studio} tale={tale} />}
      {!talking && !tale.night && <PointerHint studio={studio} hint={tale.hint()} />}
      <DiceTray studio={studio} />
      <FightWheel studio={studio} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 grid grid-cols-[minmax(0,1fr)] justify-items-center gap-1.5 p-1.5">
        {tale.offer && !talking && <Offer tale={tale} />}
        {complaint && <p role="status" className="panel border-blood px-3 py-1 text-[#ff9d8c]">{complaint}</p>}
        {talking ? <Talk studio={studio} tale={tale} /> : !tale.map && <Dock studio={studio} tale={tale} />}
        <PadBar studio={studio} />
      </div>
    </>
  )
}
/** Dark while the party is on the way to another scene, with the name of the place they come to. */
export function Veil({ studio }: { studio: Studio }) {
  const { curtain } = studio
  return <div className="veil" data-dark={curtain?.dark || undefined} role="status" aria-live="polite">{curtain && <p className="title">{curtain.name}</p>}</div>
}
/** While a sequence has the camera: only the picture, and the way out. */
function Curtain({ studio, tale }: { studio: Studio; tale: Tale }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" data-sequence>
      <div className="h-[7%] bg-black" />
      <div className="flex h-[9%] min-h-12 items-center justify-end gap-3 bg-black px-3 *:pointer-events-auto">
        <PadBar studio={studio} />
        <button className="btn" title="The story goes on as if you had seen it all (Space)" onClick={() => tale.skip()}>Skip</button>
      </div>
    </div>
  )
}
/** What can be done with a thing, when it is more than one. */
function Offer({ tale }: { tale: Tale }) {
  const { object, uses } = tale.offer!
  return (
    <div role="alertdialog" aria-label={nameOfObject(object)} className="panel pointer-events-auto flex flex-wrap items-center gap-2 border-jade p-3">
      <b className="title px-1 text-2xl">{nameOfObject(object)}</b>
      {uses.map((use, i) => <button key={use} className={`btn ${i === 0 ? 'btn-main' : ''}`} onClick={() => tale.use(object, use)}>{USE_WORDS[use]}</button>)}
      <button className="btn" onClick={() => tale.decline()}>Leave it</button>
    </div>
  )
}
function Dock({ studio, tale }: { studio: Studio; tale: Tale }) {
  const desk = studio.desk!
  const { shown } = studio.session!.snapshot
  const waits = tale.leader !== null && tale.isAlone(tale.leader)
  const shapes = Object.keys(FORMATIONS)
  return (
    <div className="dock pointer-events-none *:pointer-events-auto" data-pad="dock" data-ui-beside>
      <div className="flex flex-wrap justify-center gap-2" data-pad="bar" role="group" aria-label="What the party can do">
        <button className="btn" aria-pressed={tale.journalOpen} title="What there is to do (J)" onClick={() => tale.showJournal()}>Journal</button>
        <button className="btn" title="Where everything is, and where the quests go on (M)" onClick={() => tale.showMap()}>Map</button>
        <button className="btn" aria-pressed={desk.page !== null} title="Skills, spells, numbers and gear (B)" onClick={() => desk.toggle()}>Book</button>
        <button className="btn" aria-pressed={tale.goods !== null} title="What everybody carries together (U)" onClick={() => tale.showBag()}>Bag</button>
        <button className="btn" aria-pressed={tale.company} title="Rest, and choose who comes along (N)" onClick={() => tale.showCompany()}>Company</button>
        <button className="btn" aria-pressed={tale.armed} title="The next one you click is attacked, and whoever is selected strikes first (X)" onClick={() => tale.arm()}>Attack</button>
        <button className="btn" aria-pressed={tale.sneaking} title="Everybody on tiptoe, at half the pace. The squares show where you would be seen (V)" onClick={() => tale.sneak()}>Sneak</button>
        <button className="btn" aria-pressed={tale.inRounds} title="Hero by hero, in rounds of six seconds, without a fight (T)" onClick={() => tale.setRounds()}>Round by round</button>
        {tale.inRounds && <button className="btn btn-main" title="Now everybody else has six seconds (Enter)" onClick={() => tale.endRound()}>End round{tale.leader ? `, ${tale.leftOf(tale.leader)} feet left` : ''}</button>}
        {tale.leader && desk.party.length > 1 && <button className="btn" aria-pressed={waits} title={waits ? 'Walks with the others again' : 'The others go on without them'} onClick={() => tale.stay(tale.leader!, !waits)}>{waits ? 'Come along' : 'Wait here'}</button>}
        {desk.party.length > 2 && <button className="btn" title="How the others walk behind whoever goes first" onClick={() => tale.form(shapes[(shapes.indexOf(tale.formation) + 1) % shapes.length]!)}>{FORMATIONS[tale.formation]?.name ?? 'Wedge'}</button>}
      </div>
      <div className="dock-party" role="group" aria-label="Party">
        {desk.party.map((id) => {
          const p = personOf(shown, id)
          const share = p.hp / Math.max(1, p.max)
          return (
            <PartyCard key={id} id={id} name={p.name} face={p.face} picture={pictureOf(studio, p)} back={p.back} health={share} hp={p.dead ? 'dead' : `${p.hp}/${p.max}`} color={healthColor(share)} effects={p.effects}
              selected={id === tale.leader} down={!p.up} waiting={p.level ? { glyph: 'grow', name: p.level } : undefined} note={p.level ? `${p.name}: ${p.level} (K)` : tale.isAway(id) ? `${p.name} waits somewhere else` : tale.isAlone(id) ? `${p.name} waits here` : id === tale.leader ? `${p.name} goes first and does the talking` : p.name}
              onPress={() => { if (id === desk.selected) studio.stage?.focus(id); else desk.select(id) }} onOpen={() => desk.open(p.level ? 'level' : 'hero')} />
          )
        })}
      </div>
    </div>
  )
}
/** The quest the player follows, or else the most important open one, so that nobody has to look it up. */
function Tracker({ tale }: { tale: Tale }) {
  const quest = tale.following ?? tale.journal.filter((q) => q.status === 'active').sort((a, b) => Number(b.main) - Number(a.main))[0]
  if (!quest) return null
  return <button type="button" className="tracker" title="Open the journal (J)" onClick={() => tale.showJournal(true)}><b className="title text-2xl">{quest.name}</b><Objectives of={{ ...quest, objectives: quest.objectives.filter((o) => o.status === 'open') }} /></button>
}
export function NewsList({ tale }: { tale: Tale }) {
  return <ul className="news" aria-live="polite">{tale.news.map((n) => <NewsItem key={n.id} tale={tale} id={n.id} kind={n.kind} title={n.title} text={n.text} />)}</ul>
}
function NewsItem({ tale, id, kind, title, text }: { tale: Tale; id: number; kind: string; title: string; text: string }) {
  useEffect(() => {
    const timer = setTimeout(() => tale.forget(id), 6000)
    return () => clearTimeout(timer)
  }, [tale, id])
  return <li data-kind={kind}>{title && <span>{title}</span>}<b>{text}</b></li>
}
/** Places on the table that can be opened: a mark that stays with them while the camera moves. */
function Marks({ studio, tale }: { studio: Studio; tale: Tale }) {
  const ref = useRef<HTMLDivElement>(null)
  const { spots, piles, camps, passages } = tale
  useEffect(() => {
    let frame = requestAnimationFrame(function follow() {
      for (const it of ref.current?.children ?? []) {
        const spot = spots.find((s) => s.key === (it as HTMLElement).dataset['spot'])
        const pile = piles.find((p) => p.id === (it as HTMLElement).dataset['pile'])
        const camp = camps.find((c) => c.key === (it as HTMLElement).dataset['camp'])
        const passage = passages.find((p) => p.key === (it as HTMLElement).dataset['passage'])
        const middle = passage ? passage.at : camp ? camp.at : spot ? tale.spotMiddle(spot) : pile?.at
        const at = middle && studio.stage?.toScreen(middle)
        if (at) (it as HTMLElement).style.transform = `translate(${toUi(at.x)}px, ${toUi(at.y)}px) translate(-50%, -50%)`
      }
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [spots, piles, camps, passages, studio, tale])
  return (
    <div ref={ref} className="spots">
      {spots.map((spot) => <button key={spot.key} type="button" data-spot={spot.key} aria-label={spot.name} title={spot.name} onClick={() => { if (tale.armed) tale.arm(false); void tale.turnTo({ do: 'open', spot }) }}><i /><span>{spot.name}</span></button>)}
      {camps.map((camp) => <button key={camp.key} type="button" data-camp={camp.key} aria-label={camp.name} title={`${camp.name}: rest, and choose who comes along`} onClick={() => { if (tale.armed) tale.arm(false); void tale.click(tale.hitAt(camp.at)) }}><b><Glyph name="flame" size={24} /></b><span>{camp.name}</span></button>)}
      {passages.map((p) => <button key={p.key} type="button" data-passage={p.key} aria-label={p.name} title={p.name} onClick={() => { if (tale.armed) tale.arm(false); void tale.turnTo({ do: 'leave', passage: p.passage }) }}><b><Glyph name="way" size={24} /></b><span>{p.name}</span></button>)}
      {piles.map((pile) => (
        <button key={pile.id} type="button" data-pile={pile.id} data-loot={pile.state} aria-disabled={pile.state !== 'full'} aria-label={pile.state === 'full' ? `Search ${pile.name}` : `${pile.name}, ${pile.state}`} onClick={() => { if (pile.state === 'full') { if (tale.armed) tale.arm(false); void tale.turnTo({ do: 'search', pile: pile.id }) } }}>
          <b><Glyph name={pile.state === 'full' ? 'bag' : pile.state === 'looted' ? 'done' : 'skull'} size={pile.state === 'full' ? 24 : 15} /></b><span>{pile.name}{pile.state === 'full' ? '' : <i className="loot-state">{pile.state}</i>}</span>
        </button>
      ))}
    </div>
  )
}
/** How a fight ended that was only a part of the story. After a victory the story goes on by itself. */
export function TaleEnding({ tale }: { tale: Tale }) {
  if (tale.outcome !== 'lost') return <div role="status" className="panel px-6 py-4 text-center"><h2 className="title text-4xl">{tale.outcome === 'fled' ? 'The heroes got away' : tale.outcome === 'parted' ? 'They have lost sight of each other' : 'The fight is won'}</h2></div>
  return (
    <div data-pad="ending" className="panel pointer-events-auto grid justify-items-center gap-3 px-6 py-4 text-center">
      <h2 className="title text-4xl">The heroes have fallen</h2>
      <div className="flex flex-wrap justify-center gap-2">
        {tale.mayLose && <button className="btn" onClick={() => void tale.goOn()}>Live with it</button>}
        <button className="btn btn-main" onClick={() => void tale.again()}>Fight again</button>
        <button className="btn" onClick={() => void tale.back()}>Back to before the fight</button>
      </div>
    </div>
  )
}
