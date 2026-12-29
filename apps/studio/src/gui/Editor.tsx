// The player makes a hero. The first scene of the game is the background, and the hero already stands in it. The shoulder buttons turn the pages, left and right
// change a value, and a name can be written with the controller. All thinking is done in game/making.ts.
import { heroVoices, takesOf } from '@fukuro/assets-heroes'
import { BODY, FACE, type Slider } from '@fukuro/body'
import { ABILITIES, ABILITY_NAMES, FAVORS, alignmentWord, look, looksOf } from '@fukuro/rules'
import { Cap, Choice, Frame, Glyph, Plank, Row, Slide, toUi, type GlyphName } from '@fukuro/ui'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { BEARD_STYLES, CLOTHS, FIGURES, type Growth, HAIRS, HIGHEST, IRIS_KINDS, LONGEST_NAME, LOWEST, OUTFITS, PUPIL_KINDS, SKINS, STYLES, TRIMS, type Making, type Picking } from '../game/making.ts'
import { openOn } from '../game/level.ts'
import { lookOf, paintedAs } from '../game/looks.ts'
import { faceOf, symbolOfClass } from '../game/symbols.ts'
import { playFile } from '../sound.ts'
import { content, type Sitter, type Studio } from '../studio.ts'
import { signed } from '../ui/parts.tsx'
import { after } from './after.ts'
import { LetterBoard } from '@fukuro/game/ui'
import { Colors } from './Colors.tsx'
import { Foot } from './parts.tsx'
import { PhotoStudio } from './PhotoStudio.tsx'
import { Feats, People, Skills, Spells } from './Picking.tsx'
import { Gui } from './World.tsx'

const TABS: { id: 'looks' | 'face' | 'body' | 'people' | 'calling' | 'scores' | Picking | 'portrait' | 'name'; name: string; glyph: GlyphName; near?: 'face' | 'body' }[] = [{ id: 'looks', name: 'Looks', glyph: 'mirror' }, { id: 'face', name: 'Face', glyph: 'head', near: 'face' }, { id: 'body', name: 'Body', glyph: 'person', near: 'body' }, { id: 'people', name: 'People', glyph: 'house', near: 'body' }, { id: 'calling', name: 'Calling', glyph: 'star', near: 'body' }, { id: 'scores', name: 'Scores', glyph: 'power' }, { id: 'feats', name: 'Feats', glyph: 'rise' }, { id: 'skills', name: 'Skills', glyph: 'search' }, { id: 'spells', name: 'Spells', glyph: 'book' }, { id: 'portrait', name: 'Portrait', glyph: 'camera' }, { id: 'name', name: 'Name', glyph: 'scroll' }]
const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`
interface PageProps { studio: Studio; making: Making }

export function Editor({ studio, making }: PageProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('looks')
  useEffect(() => { if (!dialog.current!.open) { dialog.current!.showModal(); dialog.current!.focus({ preventScroll: true }) } }, [])
  // The hero stands in the middle of what the frame leaves free.
  useEffect(() => {
    const cover = () => {
      const { width, height } = frame.current!.getBoundingClientRect()
      if (innerWidth > innerHeight) studio.cover(0, toUi(width), 0, 0)
      else studio.cover(0, 0, 0, toUi(height))
    }
    cover()
    const watch = new ResizeObserver(cover)
    watch.observe(frame.current!)
    addEventListener('resize', cover)
    return () => { watch.disconnect(); removeEventListener('resize', cover) }
  }, [studio])
  const drag = (event: PointerEvent<HTMLDivElement>) => { if (event.buttons) studio.turnHero(event.movementX * 0.01) }
  /** Where the photo hangs, in front of the hero. */
  const [place, setPlace] = useState<HTMLElement | null>(null)
  const { wrong, choice, now } = making
  const { type } = studio.pad
  const open: Partial<Record<string, number>> = openOn(making.made.open)
  // Not every class has spells.
  const tabs = TABS.filter((it) => it.id !== 'spells' || making.made.picks.spells)
  return (
    <Gui studio={studio}>
      <dialog ref={dialog} tabIndex={-1} className="g-editor" aria-label="Your hero" data-page="hero" data-ui-window="editor"
        onCancel={(event) => { if (event.target !== dialog.current) return; event.preventDefault(); making.cancel() }}
        onClose={(event) => { if (event.target === dialog.current && dialog.current?.isConnected) dialog.current.showModal() }}>
        <div className="g-editor-view" onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={drag} />
        {tab === 'portrait' && <div className="g-editor-photo" ref={setPlace} />}
        <p className="g-editor-name">{choice.name.trim() || 'No name yet'}<small>{making.peoples.length > 1 ? `${making.ancestry.name} ${now.name.toLowerCase()}` : now.name}</small></p>
        {tab !== 'portrait' && <div className="g-editor-turn" data-ui-skip>
          <button type="button" className="btn" aria-label="Turn left" title="Turn left" onClick={() => studio.turnHero(-0.5)}>↶</button>
          <button type="button" className="btn" aria-pressed={making.near === 'face'} onClick={() => making.lookAt(making.near === 'face' ? 'body' : 'face')}>{making.near === 'face' ? 'Whole figure' : 'Face'}</button>
          <button type="button" className="btn" aria-label="Turn right" title="Turn right" onClick={() => studio.turnHero(0.5)}>↷</button>
        </div>}
        <Frame kind="big" className="g-editor-frame" ref={frame}>
          <nav className="g-tabs" role="tablist" data-ui-skip>
            <Cap name="lb" type={type} />
            {tabs.map((it) => <button key={it.id} type="button" role="tab" tabIndex={-1} aria-selected={tab === it.id} data-on={tab === it.id || undefined} aria-label={it.name} title={it.name} onClick={() => { setTab(it.id); if (it.near) making.lookAt(it.near) }}><Glyph name={it.glyph} size="1.5em" /><span>{it.name}</span>{(open[it.id] ?? 0) > 0 && <i className="g-tab-open" title={`${open[it.id]} left to choose`}>{open[it.id]}</i>}</button>)}
            <Cap name="rb" type={type} />
          </nav>
          <div className="g-sheet" role="tabpanel" key={tab}>
            {tab === 'looks' ? <Looks studio={studio} making={making} /> : tab === 'face' ? <Face studio={studio} making={making} /> : tab === 'body' ? <Body studio={studio} making={making} /> : tab === 'people' ? <People making={making} /> : tab === 'calling' ? <Callings studio={studio} making={making} /> : tab === 'scores' ? <Scores studio={studio} making={making} /> : tab === 'feats' ? <Feats making={making} /> : tab === 'skills' ? <Skills making={making} /> : tab === 'spells' ? <Spells making={making} /> : tab === 'portrait' ? <Photo studio={studio} making={making} place={place} /> : <Name studio={studio} making={making} />}
          </div>
          <div className="g-editor-end">
            {wrong && <p role="status" className="g-bad">{wrong}</p>}
            {making.incomplete
              ? <Plank data-deed="Choose the rest" onClick={() => making.fillUp()}>Choose the rest for me</Plank>
              : <Plank data-ui-key="start" data-ui-words="Begin" disabled={wrong !== null} onClick={() => making.begin()}>Begin</Plank>}
          </div>
        </Frame>
        <button type="button" hidden data-ui-key="b" data-ui-words="Back" onClick={() => making.cancel()} />
        <Foot studio={studio} silent />
      </dialog>
    </Gui>
  )
}

function Looks({ making }: PageProps) {
  const { looks } = making.choice
  const turn = (near: 'body' | 'face', change: (by: 1 | -1) => void) => (by: 1 | -1) => { making.lookAt(near); change(by) }
  const styles = STYLES.map((it) => it.id)
  const outfits = OUTFITS.map((it) => it.id as string)
  const beards = BEARD_STYLES.map((it) => it.id)
  /** Ears or a tail, for a people that has them. */
  const growth = (word: Growth, name: string, near: 'body' | 'face') => {
    const all = making.growths(word)
    return all.length > 0 && <Choice name={name} value={all.find((it) => it.id === looks[word])?.name} turn={turn(near, (by) => making.look({ [word]: after(all.map((it) => it.id), looks[word], by) }))} />
  }
  return (
    <>
      <Choice data-first="" name="Figure" value={FIGURES.find((it) => it.id === looks.figure)?.name} turn={turn('body', (by) => making.figure(after(FIGURES.map((it) => it.id as string), looks.figure, by)))} />
      <Colors name="Skin" colors={SKINS} value={looks.skin} turn={turn} near="face" onPick={(skin) => making.look({ skin })} />
      <Choice name="Hair" value={STYLES.find((it) => it.id === looks.style)?.name} turn={turn('face', (by) => making.look({ style: after(styles, looks.style, by) }))} />
      <Colors name="Color of hair" colors={HAIRS} value={looks.hair} turn={turn} near="face" onPick={(hair) => making.look({ hair })} />
      {growth('ears', 'Ears', 'face')}
      {growth('tail', 'Tail', 'body')}
      {looks.figure === 'figure.person-man' && <Choice name="Beard" value={BEARD_STYLES.find((it) => it.id === looks.beard)?.name} turn={turn('face', (by) => making.look({ beard: after(beards, looks.beard, by) }))} />}
      <Choice name="Clothes" value={OUTFITS.find((it) => it.id === looks.outfit)?.name} turn={turn('body', (by) => making.look({ outfit: after(outfits, looks.outfit, by) }))} />
      <Colors name="Main color" colors={CLOTHS} value={looks.cloth} turn={turn} near="body" onPick={(cloth) => making.look({ cloth })} />
      <Colors name="Second color" colors={TRIMS} value={looks.trim} turn={turn} near="body" onPick={(trim) => making.look({ trim })} />
      <Surprise making={making} />
    </>
  )
}
const Surprise = ({ making }: { making: Making }) => <button type="button" hidden data-ui-key="y" data-ui-words="Surprise me" onClick={() => making.surprise(Math.random)} />
function Slides({ making, sliders, first }: { making: Making; sliders: readonly Slider[]; first?: boolean }) {
  const { shape } = making
  return sliders.map(({ key, name, least, most, step, usual }, i) => {
    const value = shape[key]!
    // A number between -100 and 100 says more than one with a point in it.
    const shown = key === 'height' ? `${value} cm` : key === 'age' ? `${value}` : `${Math.round(value * 100)}`
    return <Slide key={key} data-first={first && i === 0 ? '' : undefined} name={name} value={value} least={least} most={most} step={step} {...(least < 0 ? { usual } : {})} shown={shown} onChange={(to) => making.slide(key, to)} />
  })
}
function EyeChoices({ making }: { making: Making }) {
  const { looks } = making.choice
  const { eyes: colors, theirs } = making
  const turn = (_near: 'body' | 'face', change: (by: 1 | -1) => void) => change
  const irises = IRIS_KINDS.map((it) => it.id as string)
  const pupils = PUPIL_KINDS.map((it) => it.id as string)
  return (
    <>
      <Colors name="Color" colors={colors} value={looks.eyes} turn={turn} near="face" onPick={(eyes) => making.look({ eyes })} />
      {/* Nothing: like the first one. */}
      <Colors name="Other eye" colors={['', ...colors]} value={looks.otherEye} turn={turn} near="face" onPick={(otherEye) => making.look({ otherEye })} />
      {/* What all of a people have, nobody chooses. */}
      {theirs.looks['iris'] === undefined && <Choice name="Iris" value={IRIS_KINDS.find((it) => it.id === looks.iris)?.name} turn={(by) => making.look({ iris: after(irises, looks.iris, by) })} />}
      {theirs.looks['pupil'] === undefined && <Choice name="Pupils" value={PUPIL_KINDS.find((it) => it.id === looks.pupil)?.name} turn={(by) => making.look({ pupil: after(pupils, looks.pupil, by) })} />}
    </>
  )
}
function Face({ making }: PageProps) {
  const { faces, face } = making
  const keys = FACE.flatMap((group) => group.sliders.map((it) => it.key))
  return (
    <>
      <Choice data-first="" name="Kind of face" value={face ?? 'Your own'} turn={(by) => { making.face = face === null ? faces.at(by < 0 ? -1 : 0)! : after(faces, face, by) }} />
      {FACE.map(({ name, sliders }) => <section key={name} className="g-slides"><h3>{name}</h3>{name === 'Eyes' && <EyeChoices making={making} />}<Slides making={making} sliders={making.choice.looks.ears ? sliders.filter((it) => it.key !== 'elfEars') : sliders} /></section>)}
      <button type="button" hidden data-ui-key="x" data-ui-words="As at first" disabled={making.begun(keys)} onClick={() => making.asBegun(keys)} />
      <Surprise making={making} />
    </>
  )
}
function Body({ making }: PageProps) {
  const keys = BODY.map((it) => it.key)
  return (
    <>
      <Slides making={making} sliders={BODY} first />
      <button type="button" hidden data-ui-key="x" data-ui-words="As at first" disabled={making.begun(keys)} onClick={() => making.asBegun(keys)} />
      <Surprise making={making} />
    </>
  )
}
function Callings({ making }: PageProps) {
  const { kinds, now, stands } = making
  return <>{kinds.map((kind) => (
    <Row key={kind.id} data-first={kind === now ? '' : undefined} on={kind === now} aria-pressed={kind === now} data-deed={kind === now ? '' : 'Choose'} className="g-calling" onClick={() => making.kind(kind.id)}>
      <Glyph name={symbolOfClass(kind.class, content)} size="2.4em" />
      <span className="words"><b>{kind.name}</b><small>{kind.text}</small>{kind === now && <ul>{kind.can.map((it) => <li key={it}>{it}</li>)}</ul>}</span>
    </Row>
  ))}
  {making.ancestry.favoredClasses > 0 && <section className="g-slides"><h3>Their favored class: what each level brings</h3><Choice name="First level" value={making.choice.favored === 'hp' ? '1 hit point more' : '1 skill point more'} title="The favored class is the one they begin with. Each new level in it asks again" turn={(by) => making.set({ favored: after(FAVORS, making.choice.favored, by) })} /></section>}
  {stands.length > 0 && <section className="g-slides"><h3>What they stand for</h3>{stands.map((l) => <Choice key={l.id} name={l.name} value={alignmentWord(l, making.choice.alignment)} title={l.text} turn={(by) => making.stand(l, by)} />)}</section>}</>
}
function Scores({ making }: PageProps) {
  const { choice, left, now } = making
  const free = making.birth.freeScores
  const usual = ABILITIES.every((a) => choice.scores[a] === now.scores[a]) && choice.freeScore === now.freeScore
  return (
    <>
      <p className="g-points"><b>{left}</b> {left === 1 ? 'point' : 'points'} left <span className="g-soft">These suit a {now.name.toLowerCase()}. High ones cost more, from {LOWEST} to {HIGHEST}.</span></p>
      {ABILITIES.map((ability, i) => (
        <Choice key={ability} data-first={i === 0 ? '' : undefined} name={capital(ABILITY_NAMES[ability])} aria-valuenow={making.total(ability)} data-least={!making.canStep(ability, -1) || undefined} data-most={!making.canStep(ability, 1) || undefined} turn={(by) => making.step(ability, by)}>
          <b className="g-score">{making.total(ability)}</b><small className="g-soft">{signed(Math.floor((making.total(ability) - 10) / 2))}</small>
        </Choice>
      ))}
      {free > 0 && <Choice name="Gifted in" value={`${capital(ABILITY_NAMES[choice.freeScore])} +2`} title="Your people are good at one thing of your choice: this score is 2 higher" turn={(by) => making.raise('freeScore', after(ABILITIES, choice.freeScore, by))} />}
      {free > 1 && <Choice name="And in" value={`${capital(ABILITY_NAMES[choice.otherScore])} +2`} title="A second score that is 2 higher" turn={(by) => making.raise('otherScore', after(ABILITIES, choice.otherScore, by))} />}
      <button type="button" hidden data-ui-key="x" data-ui-words="Usual scores" disabled={usual} onClick={() => making.usual()} />
    </>
  )
}
/** The hero as whoever takes pictures sees them. */
function sitting({ prepared: { state, ids }, key }: Making): Sitter {
  const id = ids[key]!
  return look(state, content, (w) => ({ id, look: lookOf(w, id), face: faceOf(w, id), asked: looksOf(state.creatures[id]!, content.leanings) }))
}
function Photo({ studio, making, place }: PageProps & { place: HTMLElement | null }) {
  const entry = making.scene.creatures.find((c) => c.key === making.key)!
  return <PhotoStudio studio={studio} sitter={sitting(making)} name={entry.hero!.name} kin={`${paintedAs(content, making.ancestry.id)} ${making.now.name}`} value={making.choice.portrait} character={entry} place={place} onChange={(portrait) => making.set({ portrait })} />
}
function Name({ studio, making }: PageProps) {
  const { choice } = making
  const voices = heroVoices()
  // Whoever has keys writes; with a controller the letters are picked.
  const picks = studio.pad.active && !studio.pad.keys
  const say = (voice: string) => {
    making.look({ voice })
    const take = takesOf(voice, 'start')[0] ?? takesOf(voice, 'strike')[0]
    if (take && studio.settings.volume > 0) playFile(take, studio.settings.volume)
  }
  return (
    <>
      <div className="g-letters">
        <input type="text" data-first={picks ? undefined : ''} data-ui-skip={picks || undefined} value={choice.name} maxLength={LONGEST_NAME} aria-label="Name" placeholder="Name" autoComplete="off" spellCheck={false} onChange={(event) => making.set({ name: event.target.value })} />
        {picks && <LetterBoard large={making.begins} onLetter={(c) => making.letter(c)} onErase={() => making.erase()} />}
      </div>
      {voices.length > 0 && <Choice name="Voice" value={capital((choice.looks.voice || voices[0]!).slice('hero-'.length))} turn={(by) => say(after(voices, choice.looks.voice, by))} />}
      <button type="button" hidden data-ui-key="y" data-ui-words="Another name" onClick={() => making.anotherName()} />
      {picks && <button type="button" hidden data-ui-key="x" data-ui-words="Delete" disabled={choice.name === ''} onClick={() => making.erase()} />}
    </>
  )
}
