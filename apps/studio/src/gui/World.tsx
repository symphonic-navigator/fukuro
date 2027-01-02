// Between the fights: the party walks around, talks, and has a look at things.
import { GameStyles } from '@fukuro/game/view'
import { nameOfObject } from '@fukuro/crpg'
import { Cap, Frame, Glyph, Heading, toUi, uiHeight, uiWidth, unitSize, useRoom, type GlyphName, Key, Ways } from '@fukuro/ui'
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { CLOSING, OPENING } from '../game/dream.ts'
import { openChapter } from '../game/book.ts'
import { aloneItem, orderItems } from '../game/orders.ts'
import { openLevel, whoChooses, whoRises } from '../game/rises.ts'
import { perilWords } from '../story/peril.ts'
import type { Tale } from '../story/tale.ts'
import { ownLayout } from '../own-looks.ts'
import type { Studio } from '../studio.ts'
import { PlaceMarks } from '../ui/Directed.tsx'
import { CombatBanner, Edge } from './Banner.tsx'
import { Book } from './Book.tsx'
import { NightOver } from './NightOver.tsx'
import { GoodsWindow } from './GoodsWindow.tsx'
import { Asking, News } from './News.tsx'
import { AimCard, PointerHint } from './Hint.tsx'
import { LoadingBar } from './Loading.tsx'
import { Foot, Shape } from './parts.tsx'
import { ActionBar, Piece } from './Pieces.tsx'
import { QuestPointer } from './Quest.tsx'
import { LookBack, ReplayScreen } from './Replay.tsx'
import { Eyes, Footing, MeetingPlate, Standings } from './Meeting.tsx'
import { Side } from './Side.tsx'
import { StillSign } from './StillSign.tsx'
import { ReadyChip, ReadyWindow } from './Ready.tsx'
import { TalkWindow } from './TalkWindow.tsx'
import { Wheels } from './Wheels.tsx'
import '../ui/story.css'

/** Everything of a running game is drawn in here: it gives the letters, the colors and the unit. The Studio keeps a line of its own at the top. */
export const Gui = ({ studio, children }: { studio: Studio; children: ReactNode }) => <div className="gui contents" data-bare={studio.bare || undefined} style={{ '--g-top': studio.leave || studio.making ? 'var(--inset-top, 0px)' : '60px', ...(studio.dressing?.open ? { '--g-right': 'min(396px, 40vw)' } : {}) } as CSSProperties}><GameStyles css={studio.dressing?.css ?? ownLayout} />{studio.mode === 'play' && <Edge studio={studio} />}{children}{studio.mode === 'play' && <><StillSign studio={studio} /><News studio={studio} /><CombatBanner studio={studio} /></>}</div>

export function World({ studio, tale }: { studio: Studio; tale: Tale }) {
  const desk = studio.desk!
  const talking = tale.talk !== null || tale.asking !== null
  const { showing } = tale
  const palm = useRoom('palm')
  const back = studio.recap.open || studio.recap.dark
  const beside = studio.side === 'log'
  const meets = tale.meeting !== null
  const plans = tale.meeting?.do === 'strike'
  useEffect(() => {
    if (talking || back) return
    const cover = () => { const u = unitSize(); if (showing) studio.cover(0, 0, 0, 0); else studio.cover(palm ? 5 * u : 0, uiWidth() < 900 || !beside ? 0 : 27 * u, (studio.leave ? 0 : 60) + (palm ? 0 : 2 * u), (meets ? (plans ? 36 : 24) : palm ? 5 : uiHeight() <= 30 * u ? 9 : uiWidth() <= 80 * u ? 16 : 11) * u) }
    cover()
    addEventListener('resize', cover)
    return () => removeEventListener('resize', cover)
  }, [studio, talking, showing, back, beside, meets, plans, palm])
  // The picture for the map is there when somebody opens it.
  const { scene } = tale.game.world
  useEffect(() => { void studio.sheets(scene) }, [studio, scene])
  // What the pages of the book repeat of it is over after a while.
  const complaint = tale.complaint ?? desk.complaint
  const { said } = tale
  useEffect(() => {
    if (!complaint && !said) return
    const timer = setTimeout(() => { desk.complaint = null; tale.calm() }, 4500)
    return () => clearTimeout(timer)
  }, [complaint, said, desk, tale])
  if (showing) return <Curtain studio={studio} tale={tale} />
  if (back) return <ReplayScreen studio={studio} />
  const open = openChapter(studio) !== null || tale.goods !== null || tale.night !== null || tale.ready.open
  const free = !talking && !open
  // A spell that harms is aimed as in a fight, with the die in the corner.
  const hint = free ? tale.hint() : null
  const at = tale.meeting?.do === 'strike' ? tale.meeting.at : tale.strike ? tale.hit?.actor ?? null : null
  return (
    <>
      {!talking && !tale.goods && !tale.map && !tale.night && <><PlaceMarks studio={studio} tale={tale} /><Spots studio={studio} tale={tale} /></>}
      {free && <><QuestPointer studio={studio} tale={tale} /><Piece studio={studio} name="quest" />{studio.settings.minimap !== 'off' && !palm && <Piece studio={studio} name="minimap" />}</>}
      {free && <>{!tale.meeting && <RoadDeck studio={studio} tale={tale} />}<Foot studio={studio} /></>}
      {free && <Side studio={studio} />}
      {free && <Wants studio={studio} tale={tale} />}
      {!talking && <Book studio={studio} />}
      {tale.goods && <GoodsWindow studio={studio} goods={tale.goods} />}
      {tale.night && !studio.dreams.holds && <NightOver studio={studio} tale={tale} />}
      {tale.ready.open && <ReadyWindow studio={studio} tale={tale} />}
      {tale.hurdle && free && <Hurdle studio={studio} tale={tale} />}
      {free && <><Eyes studio={studio} tale={tale} /><Standings studio={studio} tale={tale} /><Footing tale={tale} /></>}
      {tale.meeting && free && <MeetingPlate studio={studio} tale={tale} />}
      {hint && at && <AimCard studio={studio} hint={hint} id={at} />}
      {free && <PointerHint studio={studio} hint={at ? null : hint} />}
      {talking && <TalkWindow studio={studio} tale={tale} />}
      <Wheels studio={studio} />
      <Asking above={open}>{tale.offer && !talking && <Offer tale={tale} />}</Asking>
    </>
  )
}
/** Over the head of everybody who has something to say. A press listens to them. */
function Wants({ studio, tale }: { studio: Studio; tale: Tale }) {
  const ref = useRef<HTMLDivElement>(null)
  const seen = tale.people
  const all = tale.signs.filter((it) => seen.includes(it.id))
  const some = all.length > 0
  useEffect(() => {
    if (!some) return
    let frame = requestAnimationFrame(function follow() {
      for (const it of (ref.current?.children ?? []) as Iterable<HTMLElement>) {
        const at = studio.stage?.overHead(it.dataset['wants']!)
        it.style.visibility = at ? '' : 'hidden'
        if (at) it.style.transform = `translate(${toUi(at.x)}px, ${toUi(at.y)}px) translate(-50%, -100%)`
      }
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [some, studio])
  if (!some) return null
  return <div ref={ref} className="g-spots">{all.map((w) => <button key={w.id} type="button" className="g-hot g-says" data-wants={w.id} aria-label={`${tale.nameOf(w.id)} wants to talk to you`} onClick={() => { if (tale.aims) tale.cancel(); void tale.turnTo({ do: 'talk', id: w.id, character: w.character }) }}><b><Glyph name="speech" size={22} /></b><span className="tag">{tale.nameOf(w.id)}<small>Wants to talk</small></span></button>)}</div>
}
/** Dark while the party is on the way to another scene, with the name of the place they come to. */
export function Veil({ studio }: { studio: Studio }) {
  const { curtain } = studio
  return <div className="veil gui" data-dark={curtain?.dark || undefined} role="status" aria-live="polite">{curtain && <h2>{curtain.name}</h2>}{curtain?.dark && curtain.share !== undefined && <LoadingBar share={curtain.share} name={curtain.name} />}</div>
}
/** From the evening to the morning: dark, with a pattern in it. The button is for whoever has seen it often enough. */
export function Sleeping({ studio }: { studio: Studio }) {
  const { now } = studio.dreams
  if (!now) return null
  return (
    <div key={now.id} className="g-dream" data-phase={now.phase} role="status" aria-label="The party sleeps" style={{ '--closing': `${CLOSING}s`, '--opening': `${OPENING}s` } as CSSProperties} onClick={() => studio.dreams.skip()}>
      <Piece studio={studio} name="dream" />
      {now.phase === 'dreaming' && <span className="g-dream-skip">{studio.pad.active ? <Cap name="b" type={studio.pad.type} /> : <Key>Space</Key>} Skip</span>}
    </div>
  )
}
/** While a sequence has the camera: only the picture, and the way out. */
function Curtain({ studio, tale }: { studio: Studio; tale: Tale }) {
  return (
    <div className="g-curtain" data-sequence>
      <i />
      <div><button type="button" className="btn" title="The story goes on as if you had seen it all" onClick={() => tale.skip()}>{studio.pad.active ? <Cap name="b" type={studio.pad.type} /> : <Key>Space</Key>} Skip</button></div>
    </div>
  )
}
/** What can be done with a thing, when it is more than one. */
function Offer({ tale }: { tale: Tale }) {
  const { object, uses } = tale.offer!
  return (
    <Frame kind="small" role="alertdialog" aria-label={nameOfObject(object)} className="g-ask">
      <h3>{nameOfObject(object)}</h3>
      {tale.triedWords(object).map((line) => <p key={line}>{line}</p>)}
      {uses.includes('smash') && tale.risk(object).map((line) => <p key={line}>{line}</p>)}
      <Ways ways={[...uses.map((use) => ({ words: tale.wordsFor(object, use), run: () => tale.use(object, use) })), { words: 'Leave it', back: true, run: () => tale.decline() }]} />
    </Frame>
  )
}
/** Something bad lies across the way. The words stand at its edge, where they would walk in. */
function Hurdle({ studio, tale }: { studio: Studio; tale: Tale }) {
  const ref = useRef<HTMLDivElement>(null)
  const { who, perils, found } = tale.hurdle!
  const { disarmable, guarded } = tale
  useEffect(() => {
    let frame = requestAnimationFrame(function follow() {
      const [it, at] = [ref.current, studio.stage?.overHead(who)]
      if (it && at) {
        const { offsetWidth: w, offsetHeight: h } = it
        const [wide, high] = [uiWidth(), uiHeight()]
        // Over the head of whoever stands there, and never outside the picture.
        const x = Math.min(wide - w / 2 - 8, Math.max(w / 2 + 8, toUi(at.x)))
        const y = Math.min(high - 8, Math.max(h + 8, toUi(at.y) - 40))
        it.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
      }
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [who, studio])
  const { title, lines } = perilWords(perils, (id) => tale.nameOf(id))
  return (
    <div ref={ref} className="g-hurdle">
      <Frame kind="small" role="group" aria-label={title} className="g-ask">
        <h3>{found ? `Noticed: ${title}` : title}</h3>
        <div role="status">{[...lines, ...tale.disarmTried].map((line) => <p key={line}>{line}</p>)}</div>
        <Ways still ways={[
          { words: found ? 'Go on' : guarded ? 'Open it anyway' : 'Walk through', title: found ? 'Around it, if there is a way' : 'Or the same goal once more', run: () => void tale.goThrough() },
          ...(disarmable ? [{ words: `Disarm (${tale.disarmWords(disarmable)})`, title: 'Whoever is best at it goes there and tries', run: () => void tale.disarm(disarmable.key) }] : []),
          { words: 'Stay here', back: true, run: () => tale.decline() },
        ]} />
      </Frame>
    </div>
  )
}
/** The bottom of the screen: the party, the skills of whoever goes first, and what all of them can be told to do. */
function RoadDeck({ studio, tale }: { studio: Studio; tale: Tale }) {
  const desk = studio.desk!
  const { leader } = tale
  const { shapes } = tale
  const now = shapes.findIndex((it) => it.id === tale.formation)
  const shape = `You walk as: ${shapes[now]?.name ?? ''}`
  const orders = orderItems(tale, desk).filter((it) => it.id !== 'split' || desk.heroes.length > 1).concat(tale.isSplit ? [aloneItem(tale, desk)] : [])
  return (
    <div className="g-deck" data-road>
      <Piece studio={studio} name="party" />
      {desk.selected && <ActionBar studio={studio} />}
      <div className="g-ends">
        <LookBack studio={studio} />
        <LevelChip studio={studio} tale={tale} />
        <ReadyChip studio={studio} tale={tale} />
        <div className="g-orders" data-ui-skip role="group" aria-label="What the party can do">
          {orders.map(({ id, name, glyph, note, on, run }) => <button key={id} type="button" title={name} aria-label={name} aria-pressed={on} data-note={note} onClick={run}><Glyph name={glyph!} size={24} /></button>)}
          <button type="button" title="Show what can be used" aria-label="Show what can be used" aria-pressed={studio.settings.showUses} data-note="With its name. Alt does it for as long as you hold it" onClick={() => studio.set({ showUses: !studio.settings.showUses })}><Glyph name="eye" size={24} /></button>
          {desk.party.length > 2 && <button type="button" title={shape} aria-label={shape} data-note="A press for the next shape" onClick={() => tale.form(shapes[(now + 1) % shapes.length]!.id)}><Shape of={shapes[now]?.slots ?? []} /></button>}
        </div>
      </div>
    </div>
  )
}
/** Stays as long as somebody has a level to take, or a companion something to learn, and leads there. */
function LevelChip({ studio, tale }: { studio: Studio; tale: Tale }) {
  const rising = whoRises(studio)
  const all = rising.length > 0 ? rising : whoChooses(studio)
  const what = rising.length > 0 ? 'New level' : 'Still to choose'
  // The sound comes first.
  if (all.length === 0 || tale.rises.waiting.length > 0) return null
  const { pad } = studio
  const names = all.map((id) => tale.nameOf(id))
  return (
    <button type="button" className="g-level-chip" tabIndex={-1} data-ui-skip title={`${names.join(', ')}: ${what.toLowerCase()} (Shift H)`} onClick={() => void openLevel(studio)}>
      <Glyph name="grow" size={18} /><b>{what}</b><span>{names.length > 2 ? `${names[0]} and ${names.length - 1} more` : names.join(', ')}</span>
      {pad.active && !pad.keys ? <i>Hold <Cap name="up" type={pad.type} /></i> : <Key>Shift H</Key>}
    </button>
  )
}
/** Places on the table that can be opened, gone to or searched: a mark that stays with them while the camera moves. The one the light is on says its name. */
function Spots({ studio, tale }: { studio: Studio; tale: Tale }) {
  const ref = useRef<HTMLDivElement>(null)
  const { spots, piles, camps, passages } = tale
  // Whoever wants to talk has a sign of their own over the head.
  const around = studio.showsUses ? tale.around.filter((it) => !tale.signs.some((s) => s.id === it.id)) : []
  const seen = useRef(around)
  seen.current = around
  useEffect(() => {
    let frame = requestAnimationFrame(function follow() {
      const aim = tale.aim(tale.hit)
      for (const it of (ref.current?.children ?? []) as Iterable<HTMLElement>) {
        const { spot: s, pile: p, camp: c, passage: w, around: a } = it.dataset
        const spot = spots.find((x) => x.key === s)
        const pile = piles.find((x) => x.id === p)
        const camp = camps.find((x) => x.key === c)
        const passage = passages.find((x) => x.key === w)
        const middle = a !== undefined ? seen.current.find((x) => x.id === a)?.hit.point : passage ? passage.at : camp ? camp.at : spot ? tale.spotMiddle(spot) : pile?.at
        const at = middle && studio.stage?.toScreen(middle)
        if (at) it.style.transform = `translate(${toUi(at.x)}px, ${toUi(at.y)}px) translate(-50%, -50%)`
        const on = aim !== null && ((aim.do === 'open' && spot !== undefined && aim.spot.key === spot.key) || (aim.do === 'search' && pile !== undefined && aim.pile === pile.id) || (aim.do === 'leave' && passage !== undefined && aim.passage === passage.passage) || (aim.do === 'use' && passage !== undefined && aim.object.key === passage.passage.through) || (aim.do === 'company' && camp !== undefined && aim.name === camp.name))
        if (on !== ('aimed' in it.dataset)) { if (on) it.dataset['aimed'] = ''; else delete it.dataset['aimed'] }
      }
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [spots, piles, camps, passages, studio, tale])
  const go = (run: () => unknown) => () => { if (tale.armed || tale.strike) tale.arm(false); void run() }
  const sign = (glyph: GlyphName, name: string, more?: string, act?: ReactNode) => <><b><Glyph name={glyph} size={more ? 15 : 22} /></b><span className="tag">{name}{more && <small>{more}</small>}{act}</span></>
  return (
    <div ref={ref} className="g-spots" data-names={studio.showsUses || undefined}>
      {around.map((it) => <button key={it.id} type="button" className="g-hot" data-around={it.id} aria-label={`${it.name}: ${it.note}`} onClick={go(() => tale.click(it.hit))}><i /><span className="tag">{it.name}<small>{it.note}</small></span></button>)}
      {spots.map((spot) => <button key={spot.key} type="button" className="g-hot" data-spot={spot.key} aria-label={spot.name} onClick={go(() => tale.turnTo({ do: 'open', spot }))}><i /><span className="tag">{spot.name}</span></button>)}
      {camps.map((camp) => <button key={camp.key} type="button" className="g-hot" data-camp={camp.key} aria-label={camp.name} title="Rest, and choose who comes along" onClick={go(() => tale.click({ actor: null, point: camp.at, square: null, thing: null }))}>{sign('flame', camp.name)}</button>)}
      {passages.map((p) => <button key={p.key} type="button" className="g-hot" data-passage={p.key} aria-label={p.name} onClick={go(() => tale.turnTo(tale.aimAtWay(p.passage)))}>{sign('way', p.name)}</button>)}
      {piles.map((pile) => {
        const full = pile.state === 'full'
        return <button key={pile.id} type="button" className="g-hot" data-pile={pile.id} data-loot={pile.state} data-faded={full ? undefined : ''} aria-disabled={!full} aria-label={full ? `Search ${pile.name}` : `${pile.name}, ${pile.state}`} onClick={(e) => { if (!full) return; const all = (e.target as Element).closest('[data-all]') !== null; go(() => (all ? tale.takeAll(null, { do: 'search', pile: pile.id }) : tale.turnTo({ do: 'search', pile: pile.id })))() }}>{sign(full ? 'bag' : pile.state === 'looted' ? 'done' : 'skull', pile.name, full ? undefined : pile.state, full && <span data-all title="Everything, without a look inside (Y)">Take all</span>)}</button>
      })}
    </div>
  )
}
/** How a fight ended that was only a part of the story. After a victory the story goes on by itself, and a banner says so. */
export function TaleEnding({ studio, tale }: { studio: Studio; tale: Tale }) {
  if (tale.outcome !== 'lost') return null
  return (
    <Frame kind="big" data-pad="ending" className="g-ask">
      <Heading>The heroes have fallen</Heading>
      <Ways ways={[
        { words: 'Fight again', run: () => void tale.again() },
        { words: 'Back to before the fight', run: () => void tale.back() },
        ...(tale.mayLose ? [{ words: 'Live with it', run: () => void tale.goOn() }] : []),
      ]} />
      {/* To find out why, and to change something about it. */}
      <div className="g-acts">
        <button type="button" className="btn" aria-pressed={studio.side === 'log'} onClick={() => studio.showSide(studio.side === 'log' ? null : 'log')}>What happened</button>
        {studio.hasLevels && <button type="button" className="btn" onClick={() => void studio.chooseLevel()}>Difficulty: {studio.levelName}</button>}
        {studio.menu && <button type="button" className="btn" onClick={() => studio.menu!.saves()}>Load a save</button>}
      </div>
    </Frame>
  )
}
