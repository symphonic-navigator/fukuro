// What pages are made of. Everything here wears the look of the game, and keyboard, mouse and controller know it already.
import type { ComponentProps, ReactNode } from 'react'
import { TagBar, TagKey, useHand, type Pill, Bar, Cap as AnyCap, Changes, Glyph, FaceBand as Band, Facts as AnyFacts, FitSign, ItemFacts, ItemIcon, ItemSlot, type AuraName, type Control, type GlyphName, type ItemArtName, type ItemSlotProps, type Mark, type Quality } from '@fukuro/ui'
import { useHost, type LandAroundProps, type LandProps } from './host.tsx'
import type { LineOnPage } from './lines.ts'
import type { Effected, FactSheet, HeroLeaning, LevelProgress, Thing, ThingPicture, ThingReady, ThingSheet } from './pages.ts'

export { FitSign, Key, keysIn, Told, Bar, WayCap, wayKeys, wayProps, Ways, Choice, CostMark, Float, Frame, Glyph, Heading, healthColor, hears, Needle, ItemIcon, ItemSigns, lightUp, picking, picks, Plank, Row, Rule, Sign, signed, Slide, useHand, useRoom } from '@fukuro/ui'
export type { Control, GlyphName, Press, Way } from '@fukuro/ui'

export { PageHosts, type LandAroundProps, type LandProps, type PageHost } from './host.tsx'
export { NoteList, NoteText, QuestList, QuestStory } from './quests.tsx'
export { Scale, toneOf } from './scale.tsx'
export { Sieve } from './sieve.tsx'
export { Answers, Die, Reading, RollQuestion } from './talk.tsx'
/** All sides of the die in a row, in the color of what each would mean. */
export const FaceBand = ({ of }: { of: string }) => <Band faces={of} />
export { Choose, Dial, LetterBoard, NameIt, Question, Written } from './ask.tsx'
/** A page. `name` is what its styles ask for: [data-page=<name>]. Its children are columns: section, article, aside. */
export const Page = ({ name, children, className, bare = false, ...rest }: { name: string; /** Without the line of buttons at the bottom. */ bare?: boolean } & ComponentProps<'div'>) => <div className={className ? `g-page ${className}` : 'g-page'} data-page={name} {...rest}>{children}{!bare && <Foot />}</div>
/** One column over the whole page, which scrolls if there is much in it. */
export const Scroll = ({ children }: { children: ReactNode }) => <section className="g-scroll">{children}</section>
/** The line at the bottom that says what the buttons do. A <Page> has it already. */
export const Foot = () => <>{useHost().foot()}</>
/** The action bar as one piece: both rows of twelve places, and above them its pages, the name of what is looked at and what is switched on. With the keys, and groups that open. Only for the part "bar". */
export const Belt = () => <>{useHost().belt()}</>
/** So many rounds before its end a symbol asks to be seen. */
const SOON = 3
/** Everything that lies on somebody, in small signs above their picture: what helps first, then what harms. Above each stands how long it still lasts, if it ends by itself. The mouse gives each its name. */
export function Effects({ of, most = 12 }: { of: readonly Effected[]; most?: number }) {
  if (of.length === 0) return null
  // The same from two people is there once: it counts only once.
  const each = of.filter((it, i) => of.findIndex((o) => o.name === it.name) === i)
  // What is serious is next to the face, and never among those that only count.
  const rank = (it: Effected) => (it.serious ? 0 : it.harms ? 2 : 1)
  const all = [...each].sort((a, b) => rank(a) - rank(b))
  const shown = all.length > most ? all.slice(0, most - 1) : all
  return (
    <span className="g-effects" aria-label={all.map((it) => (it.left ? `${it.name}, ${it.left}` : it.name)).join(', ')}>
      {shown.map((it) => <span key={it.name} data-harms={it.harms || undefined} data-serious={it.serious || undefined} data-ends={it.rounds != null && it.rounds <= SOON ? '' : undefined} title={it.words ?? it.name}>{it.brief && <small>{it.brief}</small>}<i><Glyph name={it.glyph as GlyphName} color={it.color} size="82%" /></i></span>)}
      {all.length > shown.length && <i title={all.slice(shown.length).map((it) => it.name).join(', ')}>+{all.length - shown.length}</i>}
    </span>
  )
}
/** The faces of the party, to choose whom the page is about. LT, RT and Tab do it too. */
export const Who = ({ keep = false }: { /** What one looks at stays in view: it is compared for somebody else. */ keep?: boolean }) => <>{useHost().who(keep)}</>
/** The portrait of somebody: as wide as its place, or `size` units wide. A line of text is about 1.5 units high. */
export function Face({ id, framed = false, whole = false, size, children }: { /** Small things on the picture, such as signs. */ children?: ReactNode; id: string; framed?: boolean; /** All of the picture, for a large one. */ whole?: boolean; size?: number }) {
  const face = useHost().face(id, framed, whole, children)
  return size === undefined ? <>{face}</> : <span className="g-sized" style={{ width: `calc(${size} * var(--u))` }}>{face}</span>
}
/** The face of whoever one talks with. It looks at the player and speaks. Where that cannot be, it is the framed portrait. */
export const Speaker = ({ id }: { id: string }) => <>{useHost().speaker(id)}</>
/** Experience on the way to the next level. */
export const Progress = ({ of: { level, words, share, ready } }: { of: LevelProgress }) => (
  <span className="level-progress" data-ready={ready > 0 || undefined}>
    <span><b>Level {level}</b><span className="tabular-nums">{words}</span></span>
    <i role="meter" aria-label="Experience" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}><i style={{ width: `${share * 100}%` }} /></i>
    {ready > 0 && <b className="level-ready">{ready === 1 ? `Level ${level + 1} is ready` : `${ready} levels are ready`}</b>}
  </span>
)
/** Where a hero stands between two ends. */
export const Leaning = ({ of }: { of: HeroLeaning }) => <>{useHost().leaning(of)}</>
/** The picture of a kind of creature, by its key: as large as its place. */
export const Creature = ({ of }: { of: string }) => <>{useHost().creature(of)}</>
/** The scene from above, with what nobody has seen yet in the dark, the way to the quest, and marks. Only for the page "map". */
export const Land = (props: LandProps) => <>{useHost().land(props)}</>
/** The land around whoever goes first, as a round window that moves along: `reach` squares wide to each side. It turns as `orders.bearings().turn` says. Only for the part "minimap". */
export const LandAround = (props: LandAroundProps) => <>{useHost().landAround(props)}</>
/** Tags that narrow a list down: several mean all of them. Y leads there and back, held it takes them off. `area` and `first`: what holds both tags and list, and the first thing in the list, as selectors. */
export const Tags = ({ of, area = '.g-page', first, onTag, onClear }: { of: readonly Pill[]; area?: string; first: string; onTag: (tag: string) => void; onClear: () => void }) => {
  const lit = useHand() !== 'mouse'
  return <><TagBar rows={[{ pills: of }]} type={useHost().pad} onTag={onTag} onClear={onClear} />{of.length > 0 && <TagKey area={area} first={first} lit={lit} onClear={onClear} />}</>
}
/** A button of whatever the player holds right now. */
export const Cap = ({ name }: { name: Control }) => <AnyCap name={name} type={useHost().pad} />
/** Facts about a skill, a spell or anything else: its symbol, its name, what it does. Children stand below. */
export const Facts = ({ of: { glyph, color, rank, art, name, line, cost, text, facts, problem }, children }: { of: FactSheet; children?: ReactNode }) =>
  <AnyFacts glyph={glyph as GlyphName} color={color} rank={rank ?? null} art={art ?? null} name={name} line={line} {...(cost ? { cost: cost as Mark } : {})} text={text} facts={facts.map(({ name: what, value }) => [what, value])} problem={problem}>{children}</AnyFacts>
const seen = ({ art, aura, sign, quality }: ThingPicture) => ({ art: art as ItemArtName, aura: aura as AuraName | null, sign: sign as GlyphName | null, quality: quality as Quality })
/** The picture of a thing, without a frame. */
export const ItemPicture = ({ of, size }: { of: ThingPicture; size?: string | number }) => { const { quality: _, ...picture } = seen(of); return <ItemIcon {...picture} {...(size === undefined ? {} : { size })} /> }
/** A thing in its frame, or an empty place (null). `place` is where it lies: things that are dragged land there. */
export const ItemTile = ({ of, name = of?.name ?? 'empty', ...rest }: { of: Thing | null; name?: string } & Omit<ItemSlotProps, 'name' | 'art' | 'aura' | 'sign' | 'quality' | 'mark' | 'isNew' | 'quest' | 'fit'>) => <ItemSlot {...(of ? { ...seen(of.picture), mark: of.corner ?? undefined, isNew: of.isNew, quest: of.quest, fit: of.fit } : {})} name={name} {...rest} />
/** On a tile: it is ready in weapon sets of this hero. What is held right now is lit. */
export const SetTag = ({ of }: { of: ThingReady | null }) => of && (
  <span className="g-set-tag" data-other={!of.mine || undefined} title={`Ready in set ${of.sets.map((it) => it.name).join(', ')} of ${of.name}`}><Face id={of.who} />{of.sets.map(({ name, held }) => <b key={name} data-held={held || undefined}>{name}</b>)}</span>
)
/** Whether a thing suits the hero, why, and who else of the party gets something out of it. An <ItemCard> has it already. */
export const Verdict = ({ of: { level, mixed, title, why, party } }: { of: NonNullable<ThingSheet['verdict']> }) => (
  <div className="g-verdict" data-level={level}>
    <p><FitSign of={{ level, mixed }} /><b>{title}</b></p><p>{why}</p>
    {party.length > 1 && <div role="group" aria-label="Who gets something out of it">{party.map((it) => <span key={it.id} data-on={it.on || undefined} data-level={it.level} title={`${it.name}: ${FITS[it.level]}`}><Face id={it.id} /><FitSign of={it} /></span>)}</div>}
  </div>
)
const FITS = { good: 'better', idle: 'no gain', unfit: 'unsuited', has: 'has it' }
/** Everything about a thing, and what it would change. Children stand below. */
export const ItemCard = ({ of: { picture, name, line, text, facts, magic, feats, changes, verdict }, children }: { of: ThingSheet; children?: ReactNode }) => (
  <ItemFacts {...seen(picture)} name={name} line={line} text={text} facts={facts.map((it) => [it.name, it.value])} magic={[...magic]}>
    {verdict && <Verdict of={verdict} />}
    {feats.length > 0 && <div className="g-feats-for" role="group" aria-label="Feats for this kind of weapon">{feats.map((it) => <p key={it.id}><Face id={it.id} /><span><b>{it.name}</b> {it.feats.join(', ')}</span></p>)}</div>}
    {changes && <Changes title={changes.title} changes={[...changes.all]} none="No number changes." />}
    {children}
  </ItemFacts>
)
/** The hero as they look now, in what is tried on. Only for the page "gear". */
export const Figure = () => <>{useHost().figure()}</>
/** Lines that stand in interface/lines.yaml for this place. Nothing, if there are none. */
export function Lines({ at, about }: { at: string; about: string }) {
  return <LineList lines={useHost().lines(at, about)} at={at} />
}
export function LineList({ lines, at }: { lines: readonly LineOnPage[]; at: string }) {
  if (lines.length === 0) return null
  return (
    <span className="g-own-lines" data-at={at}>{lines.map(({ name, text, value }) => (
      <span key={name} title={text}><span>{name}</span>{typeof value !== 'object' ? <b>{value}</b> : <>{value.text !== undefined && <b>{value.text}</b>}<Bar value={value.bar} kind="growth" /></>}</span>
    ))}</span>
  )
}
