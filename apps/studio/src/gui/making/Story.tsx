// The beginning and the end of making a hero: one sentence after the other, with gaps. Every gap leads to the page on which it is filled.
import { ABILITIES, ABILITY_NAMES } from '@fukuro/rules'
import { Cap, Plank, Told } from '@fukuro/ui'
import { useMemo, type ReactNode } from 'react'
import { chaptersOf, nextOpen, type ChapterId } from '../../game/chapters.ts'
import { numbersOf } from '../../game/numbers.ts'
import { Head, Stage } from './parts.tsx'
import { usePage } from './page.ts'

function Gap({ to, open, children }: { to: ChapterId; open: boolean; children: ReactNode }) {
  const { go } = usePage()
  return <span role="button" tabIndex={0} data-ui-press data-deed={open ? 'Say it' : 'Change it'} className="cs-gap" data-open={open || undefined} onClick={() => go(to)} onKeyDown={(event) => { if (event.key === 'Enter') go(to) }}>{children}</span>
}
const a = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`
/** So many of the things somebody can do are said here. The rest stands on the pages. */
const SOME = 8

export function StoryPage() {
  const { studio, making, onward } = usePage()
  const pad = studio.pad.active && !studio.pad.keys
  const { choice, content } = making
  const all = chaptersOf(making)
  const get = (id: ChapterId) => all.find((it) => it.id === id)
  const open = all.filter((it) => it.left > 0).length
  const [species, sex, background, stands, kind, archetype, scores, feats, spells] = (['species', 'sex', 'background', 'stands', 'class', 'archetype', 'scores', 'feats', 'spells'] as const).map(get)
  const best = [...ABILITIES].sort((x, y) => making.total(y) - making.total(x))[0]!
  const { known } = making
  const can = useMemo(() => { if (!known) return []; const { state, ids } = making.with(); return numbersOf(state, ids[making.key]!, content).traits.slice(0, SOME) }, [choice])
  const next = nextOpen(making)
  const nothing = making.untouched
  return (
    <div className="cs-story">
      <div className="cs-told">
        <h2>{open === 0 ? 'This is me' : 'Who am I?'}</h2>
        <p className="cs-tale">
          I am <Gap to="name" open={!choice.name.trim()}>{choice.name.trim() || 'someone without a name'}</Gap>, <Gap to="species" open={!species!.value}>{species!.value ? a(species!.value) : 'born as something I have not named'}</Gap>, <Gap to="sex" open={!sex!.value}>{sex!.value ? a(sex!.value.toLowerCase()) : 'a woman or a man'}</Gap>.{' '}
          {background && <><Gap to="background" open={!choice.background}>{choice.background ? content.background(choice.background).line : 'Where I grew up is another story.'}</Gap>{' '}</>}
          I became <Gap to="class" open={!kind!.value}>{kind!.value ? a(kind!.value.toLowerCase()) : 'something, but what?'}</Gap>
          {kind!.value && archetype && <>, <Gap to="archetype" open={!archetype.value}>{!archetype.value ? 'in a way of my own, or not' : choice.archetypes.length > 0 ? `and go my own way as ${a(archetype.value)}` : 'as it is in the book'}</Gap></>}.{' '}
          What I am made of is <Gap to="scores" open={scores!.left > 0}>{scores!.value ? `above all ${ABILITY_NAMES[best]}` : 'still to be seen'}</Gap>.{' '}
          I have learned <Gap to="feats" open={feats!.left > 0}>{feats!.value ?? 'tricks that nobody knows yet'}</Gap>{spells && <>, and I carry <Gap to="spells" open={spells.left > 0}>{spells.value ?? 'spells without names'}</Gap></>}.
          {stands && <>{' '}What I stand for is <Gap to="stands" open={!stands.value}>{stands.value?.toLowerCase() ?? 'nobody’s business so far'}</Gap>.</>}
        </p>
        <div className="cs-planks">
          {open === 0 && !making.wrong ? <Plank data-first="" cap={pad ? 'y' : null} onClick={() => making.begin()}>Let’s go</Plank> : next && <Plank data-first="" onClick={onward}>{nothing ? 'Begin with the first word' : `Go on: ${next.name}`}</Plank>}
          {open > 0 && <Plank cap="y" onClick={() => making.fate(Math.random)}>Let fate choose the rest</Plank>}
          {!nothing && <button type="button" className="cs-quiet" onClick={() => making.anew()}>Begin anew</button>}
        </div>
        {open === 0 ? making.wrong && <p className="g-bad" role="status">{making.wrong}</p> : <p className="g-soft">{nothing ? 'Nothing is decided. Begin with any word, in any order.' : `${open} still open. Any word, in any order.`}</p>}
        {can.length > 0 && <section className="cs-can"><h3>What I can do</h3><ul>{can.map((it) => <li key={it.id}><b>{it.name}</b> <Told>{it.text}</Told></li>)}</ul></section>}
      </div>
      <Stage />
      {open > 0 && <button type="button" hidden data-ui-key="y" data-ui-words="Let fate choose the rest" onClick={() => making.fate(Math.random)} />}
    </div>
  )
}
/** Somebody who has been there for a while: who they are is said already, and what they can do is open again. */
export function AnewPage() {
  const { making, onward } = usePage()
  const { choice, content } = making
  const { gold, level, everything, newGear } = making.again!
  const all = chaptersOf(making)
  const get = (id: ChapterId) => all.find((it) => it.id === id)
  const open = all.filter((it) => it.left > 0).length
  const [kind, archetype, scores, feats, spells, species, sex, background, stands] = (['class', 'archetype', 'scores', 'feats', 'spells', 'species', 'sex', 'background', 'stands'] as const).map(get)
  const best = [...ABILITIES].sort((x, y) => making.total(y) - making.total(x))[0]!
  const next = nextOpen(making)
  const nothing = making.untouched
  const price = gold > 0 ? `${gold.toLocaleString('en')} gold` : ''
  return (
    <div className="cs-story">
      <div className="cs-told">
        <h2>{open === 0 ? 'This is me now' : 'And if I begin again?'}</h2>
        <p className="cs-tale">
          {everything ? <>
            I am <Gap to="name" open={!choice.name.trim()}>{choice.name.trim() || 'someone without a name'}</Gap>, <Gap to="species" open={false}>{a(species!.value ?? '')}</Gap>, <Gap to="sex" open={false}>{a((sex!.value ?? '').toLowerCase())}</Gap>, and this is <Gap to="looks" open={false}>what I look like</Gap>.{' '}
            {background && <><Gap to="background" open={!choice.background}>{choice.background ? content.background(choice.background).line : 'Where I grew up is another story.'}</Gap>{' '}</>}
            {stands && <>What I stand for is <Gap to="stands" open={false}>{stands.value?.toLowerCase()}</Gap>.{' '}</>}
          </> : <>I am still {choice.name}, {a(making.ancestry.name)}. {choice.background && <>{content.background(choice.background).line}{' '}</>}But </>}
          {everything ? 'From' : 'from'} now on I am <Gap to="class" open={!kind!.value}>{kind!.value ? a(kind!.value.toLowerCase()) : 'something, but what?'}</Gap>
          {kind!.value && archetype && <>, <Gap to="archetype" open={!archetype.value}>{!archetype.value ? 'in a way of my own, or not' : choice.archetypes.length > 0 ? `and go my own way as ${a(archetype.value)}` : 'as it is in the book'}</Gap></>}.{' '}
          What I am made of is <Gap to="scores" open={scores!.left > 0}>{scores!.value ? `above all ${ABILITY_NAMES[best]}` : 'still to be seen'}</Gap>.{' '}
          I have learned <Gap to="feats" open={feats!.left > 0}>{feats!.value ?? 'tricks that nobody knows yet'}</Gap>{spells && <>, and I carry <Gap to="spells" open={spells.left > 0}>{spells.value ?? 'spells without names'}</Gap></>}.
        </p>
        <div className="cs-planks">
          {open === 0 && !making.wrong ? <Plank data-first="" onClick={() => making.begin()}>{price ? `Learn it, for ${price}` : 'Learn it'}</Plank> : next && <Plank data-first="" onClick={onward}>{nothing ? 'Begin with the first word' : `Go on: ${next.name}`}</Plank>}
          {open > 0 && <Plank cap="y" onClick={() => making.fate(Math.random)}>Let fate choose the rest</Plank>}
          <button type="button" className="cs-quiet" onClick={() => making.cancel()}>Stay as I am</button>
        </div>
        {making.wrong && open === 0 && <p className="g-bad" role="status">{making.wrong}</p>}
        <p className="g-soft">{open > 0 ? `${open} still open. ` : ''}{level > 1 ? `This is level 1. ${level === 2 ? 'Level 2 follows' : `Levels 2 to ${level} follow`} right after: what you have lived through still counts. ` : ''}{price ? `The ${price} are paid only when you say yes. ` : ''}{everything ? 'You can become somebody else, too, or stay who you are. ' : 'Your looks stay. '}{newGear ? 'You get the things of your new class instead of those you wear and hold.' : 'Your things stay.'}</p>
      </div>
      <Stage />
      {open > 0 && <button type="button" hidden data-ui-key="y" data-ui-words="Let fate choose the rest" onClick={() => making.fate(Math.random)} />}
    </div>
  )
}
/** Only the place is there: docs/cookbook/let-the-player-make-a-hero.md. */
export const MythicPage = () => (
  <>
    <Head title="Mythic path">Not in the game yet. This is the place where it will be.</Head>
    <div className="cs-mythic">
      <div className="cs-rope-row">{Array.from({ length: 10 }, (_, i) => <div key={i} className="cs-rung"><i>{i + 1}</i><span className="cs-chip" data-far>Rank {i + 1}</span></div>)}</div>
      <p>A mythic path will be shown like a class: everything it gives and everything you choose, rank by rank, before you decide.</p>
    </div>
  </>
)
