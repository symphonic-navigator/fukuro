// The body, the face, the clothes, the name and the portrait. Nobody stands there already: first there are six strangers, and one of them can come closer.
import { heroVoices, takesOf } from '@fukuro/assets-heroes'
import { BODY, EYE_SHAPES, eyesOfShape, FACE, type Slider } from '@fukuro/body'
import { LetterBoard, Written } from '@fukuro/game/ui'
import { look, looksOf } from '@fukuro/rules'
import { Choice, Frame, Glyph, hears, Plank, Portrait, Slide } from '@fukuro/ui'
import { useEffect, useMemo, useState } from 'react'
import { chaptersOf } from '../../game/chapters.ts'
import { lookOf, paintedAs } from '../../game/looks.ts'
import { BEARD_STYLES, CLOTHS, LONGEST_NAME, OUTFITS, SCALES, STYLES, TRIMS, type Gaze, type Growth, type Looks, type Making } from '../../game/making.ts'
import { faceOf } from '../../game/symbols.ts'
import { roomFor, shotOf, sitterOf } from '../../faces.ts'
import { playFile } from '../../sound.ts'
import type { Sitter } from '../../studio.ts'
import { after } from '../after.ts'
import { Colors } from '../Colors.tsx'
import { PhotoStudio, usePhoto } from '../PhotoStudio.tsx'
import { capital, Missing } from './Options.tsx'
import { Head, Leaves, Stage } from './parts.tsx'
import { usePage } from './page.ts'

/** The hero as whoever takes pictures sees them. */
export function sitting({ content, key }: Making, { state, ids }: ReturnType<Making['with']>): Sitter {
  const id = ids[key]!
  return look(state, content, (w) => ({ id, look: lookOf(w, id), face: faceOf(w, id), asked: looksOf(state.creatures[id]!, content.leanings) }))
}

type Leaf = 'looks' | 'eyes' | 'face' | 'body'
const LEAVES = [{ id: 'looks', name: 'Looks' }, { id: 'eyes', name: 'Eyes' }, { id: 'face', name: 'Face' }, { id: 'body', name: 'Body' }] as const satisfies { id: Leaf; name: string }[]
const SOMEBODY = 6
/** Milliseconds after which whoever waits for the first face hears why. */
const PATIENCE = 6000
const WORDS = {
  slow: 'The first face takes a while. The others come faster.',
  files: 'The faces did not arrive. Check your connection, then ask for six others.',
  chip: 'This device cannot draw the faces. Choose anybody: everything can be changed on the next page.',
} as const
export function LooksPage() {
  const { studio, making } = usePage()
  const [leaf, setLeaf] = useState<Leaf>('looks')
  const [others, setOthers] = useState(false)
  if (!making.has('species', 'sex')) return <><Head title="Looks">A face, a body, clothes.</Head><Missing to={making.has('species') ? 'sex' : 'species'}>{making.has('species') ? 'Say first whether you are a woman or a man.' : 'Say first what you were born as. It decides about ears, among other things.'}</Missing></>
  if (!making.has('looks') || others) return <Strangers onDone={() => setOthers(false)} />
  const turn = (to: Leaf) => { setLeaf(to); making.lookAt(to === 'face' || to === 'eyes' ? 'face' : 'body') }
  const near = making.near === 'face'
  return (
    <>
      <Head title="Looks">Every change shows at once.</Head>
      <div className="cs-three cs-wide">
        <div className="cs-rows">
          <Leaves leaves={LEAVES} now={leaf} type={studio.pad.type} onTurn={turn} />
          <div className="g-sheet" role="tabpanel" data-ui-walk key={leaf}>
            {leaf === 'eyes' ? <Eyes making={making} /> : leaf === 'looks' ? <Outside making={making} onOthers={() => setOthers(true)} /> : leaf === 'face' ? <Face making={making} /> : <Body making={making} />}
          </div>
        </div>
        <Stage><button type="button" className="cs-near" data-ui-key="rs" data-ui-words={near ? 'Whole figure' : 'Closer'} onClick={() => making.lookAt(near ? 'body' : 'face')}>{near ? 'Whole figure' : 'Closer'}</button></Stage>
      </div>
      <Surprise making={making} leaf={leaf} />
    </>
  )
}
/** The sliders of each leaf, for the way back to how they were at first. */
const AT_FIRST: Record<Leaf, () => string[]> = { looks: () => [], eyes: () => EYES.map((it) => it.key), face: () => REST.flatMap((group) => group.sliders.map((it) => it.key)), body: () => BODY.map((it) => it.key) }
/** X makes somebody else of them. Held, the sliders of this leaf are as at first. Y goes on, as everywhere here. */
function Surprise({ making, leaf }: { making: Making; leaf: Leaf }) {
  const keys = AT_FIRST[leaf]()
  return <button type="button" hidden data-ui-key="x" data-ui-words="Surprise me" data-ui-hold={making.begun(keys) ? undefined : 'As at first'} ref={hears({ 'ui-hold': () => making.asBegun(keys) })} onClick={() => making.surprise(Math.random)} />
}
function Strangers({ onDone }: { onDone: () => void }) {
  const { making } = usePage()
  const { ancestry, looks: { figure } } = making.choice
  const [round, setRound] = useState(0)
  const [news, setNews] = useState<keyof typeof WORDS | 'seen' | null>(null)
  useEffect(() => { const timer = setTimeout(() => setNews((it) => it ?? 'slow'), PATIENCE); return () => clearTimeout(timer) }, [])
  const all = useMemo(() => Array.from({ length: SOMEBODY }, () => making.stranger(Math.random)), [making, ancestry, figure, round])
  return (
    <>
      <Head title="Whom do you see in the water?">Six strangers. Take one who comes close, and then change whatever you like.</Head>
      {news && news !== 'seen' && <p className="cs-wait" role="status">{WORDS[news]}</p>}
      <div className="cs-strangers" role="tabpanel">{all.map((looks, i) => <Stranger key={`${round} ${i}`} looks={looks} first={i === 0} onSeen={() => setNews('seen')} onFailed={(why) => setNews((it) => (it === 'seen' ? it : why))} onPick={() => { making.be(looks); onDone() }} />)}</div>
      <div className="cs-planks" data-middle><Plank data-ui-key="x" data-ui-words="Six others" onClick={() => setRound(round + 1)}>Six others</Plank>{making.has('looks') && <Plank onClick={onDone}>Stay as I am</Plank>}</div>
    </>
  )
}
function Stranger({ looks, first, onSeen, onFailed, onPick }: { looks: Partial<Looks>; first: boolean; onSeen: () => void; onFailed: (why: 'files' | 'chip') => void; onPick: () => void }) {
  const { making } = usePage()
  const wish = useMemo(() => {
    const { look: seen, face } = sitting(making, making.with({ looks: { ...making.choice.looks, ...looks } }))
    const who = sitterOf(seen, 'calm', face.grown)
    return who && { look: who, face: shotOf({}, roomFor(who, face.grown), 360) }
  }, [looks])
  const photo = usePhoto(wish, onFailed)
  useEffect(() => { if (photo) onSeen() }, [photo])
  return <button type="button" data-first={first ? '' : undefined} data-deed="This one" className="cs-stranger" aria-label="This one" onClick={onPick}>{photo ? <img src={photo} alt="" /> : <Glyph name="person" size="4em" />}</button>
}
type Near = 'body' | 'face'
function Outside({ making, onOthers }: { making: Making; onOthers: () => void }) {
  const { looks } = making.choice
  const { scales } = making
  const turn = (near: Near, change: (by: 1 | -1) => void) => (by: 1 | -1) => { making.lookAt(near); change(by) }
  const styles = STYLES.map((it) => it.id)
  const outfits = OUTFITS.map((it) => it.id as string)
  const beards = BEARD_STYLES.map((it) => it.id)
  /** Ears or a tail, for a species that has them. */
  const growth = (word: Growth, name: string, near: Near) => {
    const all = making.growths(word)
    return all.length > 0 && <Choice name={name} value={all.find((it) => it.id === looks[word])?.name} turn={turn(near, (by) => making.look({ [word]: after(all.map((it) => it.id), looks[word], by) }))} />
  }
  return (
    <>
      <Choice data-first="" name="Hair" value={STYLES.find((it) => it.id === looks.style)?.name} turn={turn('face', (by) => making.look({ style: after(styles, looks.style, by) }))} />
      <Colors name="Color of hair" colors={making.hairs} value={looks.hair} turn={turn} near="face" onPick={(hair) => making.look({ hair })} />
      <Colors name="Skin" colors={making.skins} value={looks.skin} turn={turn} near="face" onPick={(skin) => making.look({ skin })} />
      {scales.length > 0 && <Choice name="Scales" value={scales.find((it) => it.id === making.scaled)?.name} turn={turn('face', (by) => making.look({ scales: after(scales.map((it) => it.id), making.scaled, by) }))} />}
      {scales.length > 0 && making.scaled !== 'none' && <Colors name="Color of scales" colors={SCALES} nothing="As in the blood" value={looks.scaleColor} turn={turn} near="face" onPick={(scaleColor) => making.look({ scaleColor })} />}
      {growth('cracks', 'Cracks', 'face')}
      {making.embers.length > 0 && looks.cracks !== 'none' && <Colors name="Glow in the cracks" colors={making.embers.map((it) => (it === 'none' ? '' : it))} nothing="Cold" value={looks.crackColor === 'none' ? '' : looks.crackColor} turn={turn} near="face" onPick={(color) => making.look({ crackColor: color || 'none' })} />}
      {growth('ears', 'Ears', 'face')}
      {growth('tail', 'Tail', 'body')}
      {looks.figure === 'figure.person-man' && <Choice name="Beard" value={BEARD_STYLES.find((it) => it.id === looks.beard)?.name} turn={turn('face', (by) => making.look({ beard: after(beards, looks.beard, by) }))} />}
      <Choice name="Clothes" value={OUTFITS.find((it) => it.id === looks.outfit)?.name} turn={turn('body', (by) => making.look({ outfit: after(outfits, looks.outfit, by) }))} />
      <Colors name="Main color" colors={CLOTHS} value={looks.cloth} turn={turn} near="body" onPick={(cloth) => making.look({ cloth })} />
      <Colors name="Second color" colors={TRIMS} value={looks.trim} turn={turn} near="body" onPick={(trim) => making.look({ trim })} />
      <button type="button" className="ui-row" onClick={onOthers}>Six other strangers</button>
    </>
  )
}
function Slides({ making, sliders, first }: { making: Making; sliders: readonly Slider[]; first?: boolean }) {
  const { shape } = making
  return sliders.map(({ key, name, least, most, step, usual }, i) => {
    const value = shape[key]!
    // A number between -100 and 100 says more than one with a point in it.
    const shown = key === 'height' ? `${value} cm` : key === 'age' ? `${value}` : `${Math.round(value * 100)}`
    return <Slide key={key} data-first={first && i === 0 ? '' : undefined} name={name} value={value} least={least} most={most} step={step} {...(least < 0 ? { usual } : {})} shown={shown} onChange={(to) => making.slide(key, to)} />
  })
}
const EYES = FACE.find((it) => it.name === 'Eyes')!.sliders
function Eyes({ making }: { making: Making }) {
  const { looks } = making.choice
  const { eyes: colors, shape } = making
  const now = eyesOfShape(shape)
  const shapes = EYE_SHAPES.map((it) => it.name)
  const turn = (_near: Near, change: (by: 1 | -1) => void) => change
  /** What all of a people have, nobody chooses. */
  const gaze = (word: Gaze, name: string) => {
    const all = making.gazes(word)
    return all.length > 1 && <Choice name={name} value={all.find((it) => it.id === looks[word])?.name ?? 'As it is'} turn={(by) => making.look({ [word]: after(all.map((it) => it.id), looks[word], by) })} />
  }
  return (
    <>
      <Choice data-first="" name="Shape" value={now ?? 'Your own'} turn={(by) => making.slides(EYE_SHAPES.find((it) => it.name === (now === null ? shapes.at(by < 0 ? -1 : 0) : after(shapes, now, by)))!.shape)} />
      <Colors name="Color" colors={colors} value={looks.eyes} turn={turn} near="face" onPick={(eyes) => making.look({ eyes })} />
      {gaze('iris', 'Iris')}
      {gaze('pupil', 'Pupils')}
      {gaze('eyeGlow', 'Glow')}
      {/* Nothing: like the first one. */}
      <Colors name="Other eye" colors={['', ...colors]} value={looks.otherEye} turn={turn} near="face" onPick={(otherEye) => making.look({ otherEye })} />
      <Slides making={making} sliders={EYES} />
    </>
  )
}
const REST = FACE.filter((it) => it.sliders !== EYES)
function Face({ making }: { making: Making }) {
  const { faces, face } = making
  return (
    <>
      <Choice data-first="" name="Kind of face" value={face ?? 'Your own'} turn={(by) => { making.face = face === null ? faces.at(by < 0 ? -1 : 0)! : after(faces, face, by) }} />
      {REST.map(({ name, sliders }) => <section key={name} className="g-slides"><h3>{name}</h3><Slides making={making} sliders={making.choice.looks.ears ? sliders.filter((it) => it.key !== 'elfEars') : sliders} /></section>)}
    </>
  )
}
const Body = ({ making }: { making: Making }) => <Slides making={making} sliders={BODY} first />

const NAMING = [{ id: 'name', name: 'Name and voice' }, { id: 'portrait', name: 'Portrait' }] as const
export function NamePage() {
  const { studio, making } = usePage()
  const [leaf, setLeaf] = useState<'name' | 'portrait'>('name')
  /** Where the photo hangs. */
  const [place, setPlace] = useState<HTMLElement | null>(null)
  const { choice, content } = making
  const person = making.has('looks')
  const sitter = useMemo(() => (person ? sitting(making, making.with()) : null), [choice, person])
  const photo = leaf === 'name' && sitter ? studio.pictureFrom(choice.portrait, sitter, true) : undefined
  const entry = making.scene.creatures.find((c) => c.key === making.key)!
  return (
    <>
      <Head title="Name and portrait">What they will call you, and the picture they will remember.</Head>
      <div className="cs-naming">
        <div className="cs-rows">
          <Leaves leaves={NAMING} now={leaf} type={studio.pad.type} onTurn={setLeaf} />
          <div className="g-sheet" role="tabpanel" key={leaf}>
            {leaf === 'name' ? <Name />
              : sitter ? <PhotoStudio studio={studio} sitter={sitter} name={choice.name.trim() || 'your hero'} kin={`${paintedAs(content, making.ancestry.id)} ${making.now.name}`} value={choice.portrait} character={entry} place={place} onChange={(portrait) => making.set({ portrait }, 'portrait')} />
              : <Missing to={chaptersOf(making).find((it) => ['species', 'sex', 'looks'].includes(it.id) && it.left > 0)!.id}>There is nobody to portray yet. Looks come first.</Missing>}
          </div>
        </div>
        <Frame kind="small" className="cs-photo cs-large">{leaf === 'portrait' && person ? <div className="cs-hang" ref={setPlace} /> : sitter ? <Portrait face={sitter.face} picture={photo} name="Your portrait" /> : <span className="cs-nobody"><Glyph name="person" size="9em" /></span>}</Frame>
      </div>
    </>
  )
}
function Name() {
  const { studio, making } = usePage()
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
        {picks ? <Written text={choice.name} empty="Your name" label="Name" /> : <input type="text" data-first="" value={choice.name} maxLength={LONGEST_NAME} aria-label="Name" placeholder="Your name" autoComplete="off" spellCheck={false} onChange={(event) => making.set({ name: event.target.value }, 'name')} />}
        {picks && <LetterBoard space={null} large={making.begins} type={studio.pad.type} onLetter={(c) => making.letter(c)} onErase={() => making.erase()} />}
      </div>
      <button type="button" className="ui-row" onClick={() => making.anotherName()}>Suggest a name</button>
      {voices.length > 0 && <Choice name="Voice" value={capital((choice.looks.voice || voices[0]!).slice('hero-'.length))} turn={(by) => say(after(voices, choice.looks.voice, by))} />}
      {!picks && <button type="button" hidden data-ui-key="x" data-ui-words="Another name" onClick={() => making.anotherName()} />}
    </>
  )
}
