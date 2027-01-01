import license from 'virtual:rules-license'
import { LOOK_CHOICES } from './code.tsx'
import { LEAST_CALM } from '@fukuro/render'
import { levelSummary, levelValues } from '@fukuro/crpg'
import { content, type Studio } from '../studio.ts'
import { useRef, useState, type SyntheticEvent } from 'react'
import { Keycap } from '@fukuro/ui'
import { keyLines, PLACES_OF_KEYS, type KeyPlace } from '../game/key-table.ts'
import { OVERTURES } from '../game/overture.ts'
import { qualityName, QUALITIES } from '../game/quality.ts'
import { BATTLES, HASTES, LIGHTNINGS, LIMITS, MINIMAPS } from '../settings.ts'
import { BUTTONS } from '../gui/Controls.tsx'
import { Dialog, Field, Pick } from './parts.tsx'

/** How much faster than usual the party walks outside of fights. */

/** How large the interface is. While somebody drags, only the number changes: otherwise the slider would run away from the pointer. */
export function SizeSlider({ studio }: { studio: Studio }) {
  const [draft, setDraft] = useState<number | null>(null)
  const held = useRef(false)
  const { size } = studio.settings
  const drop = (event: SyntheticEvent<HTMLInputElement>) => { if (!held.current) return; held.current = false; setDraft(null); studio.set({ size: Number(event.currentTarget.value) }) }
  return (
    <Field label="Size">
      <span className="flex items-center gap-3">
        <input id="size" type="range" min={0.8} max={2} step={0.1} className="w-full accent-jade" aria-label="Size of the interface" aria-valuetext={`${Math.round((draft ?? size) * 100)} percent`} value={draft ?? size}
          onPointerDown={() => { held.current = true }} onPointerUp={drop} onPointerCancel={drop} onBlur={drop}
          onChange={(e) => { const to = Number(e.target.value); if (held.current) setDraft(to); else studio.set({ size: to }) }} />
        <b className="w-14 flex-none text-right tabular-nums">{Math.round((draft ?? size) * 100)} %</b>
      </span>
    </Field>
  )
}

export function Settings({ studio, onClose, onHelp, onReports }: { studio: Studio; onClose: () => void; onHelp: () => void; onReports: () => void }) {
  const { settings, stage, quality } = studio
  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="grid gap-3">
        <SizeSlider studio={studio} />
        <p className="text-dim">Letters, buttons and windows of the whole interface. The picture stays as sharp as it is.</p>
        <Field label="Picture"><Pick label="Picture quality" value={settings.quality} onPick={(v) => studio.set({ quality: v as typeof settings.quality })} options={[...QUALITIES.map(({ id, name }) => ({ value: id as string, label: id === 'auto' && settings.quality === 'auto' ? `${name} (now ${qualityName(quality)})` : name })), ...(settings.ownQuality ? [{ value: 'own', label: `${qualityName('own')}, from ${qualityName(settings.ownQuality.from)}` }] : [])]} /></Field>
        <button className="btn" onClick={() => { onClose(); studio.chooseQuality() }}>Look at the quality, and change it</button>
        <p className="text-dim">Lamps, shadows, effects, resolution: each on its own, with the pictures per second beside them. Drawn with {stage?.backend ?? 'nothing yet'}.</p>
        <Field label="Pace"><Pick label="Pictures per second at most" value={String(settings.limit)} onPick={(v) => studio.set({ limit: Number(v) })} options={LIMITS} /></Field>
        <label className="flex items-start gap-3"><input id="calm" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.calm} onChange={(e) => studio.set({ calm: e.target.checked })} /><span>Half the pictures behind windows<br /><span className="text-dim">While a window or a conversation is open, the scene is drawn half as often as in the last minute, but at least {LEAST_CALM} times a second. The graphics chip has more time for the interface.</span></span></label>
        <Field label="Look"><Pick label="Look of the picture" value={settings.look} onPick={(look) => studio.set({ look })} options={[{ value: '', label: 'As the scene says' }, { value: 'none', label: 'Always the usual one' }, ...LOOK_CHOICES]} /></Field>
        <Field label="Small map"><Pick label="Small map in the corner" value={settings.minimap} onPick={(v) => studio.set({ minimap: v as typeof settings.minimap })} options={MINIMAPS.map(([value, label]) => ({ value, label }))} /></Field>
        <Field label="Lightning"><Pick label="How lightning looks" value={settings.lightning} onPick={(v) => studio.set({ lightning: v as typeof settings.lightning })} options={LIGHTNINGS.map(([value, label]) => ({ value, label }))} /></Field>
        <label className="flex items-start gap-3"><input id="upscale" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.upscale} onChange={(e) => studio.set({ upscale: e.target.checked })} /><span>Upscale with FSR 1<br /><span className="text-dim">Draws about half the pixels or fewer and enlarges them with sharp edges.</span></span></label>
        <label className="flex items-start gap-3"><input id="pace" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.showPace} onChange={(e) => studio.set({ showPace: e.target.checked })} /><span>Show pictures per second<br /><span className="text-dim">With the pixels drawn, the graphics interface and the time the program needs.</span></span></label>
        <Field label="Sound"><input id="volume" type="range" min={0} max={1} step={0.1} className="w-full accent-jade" aria-label="Volume of everything, and of voices" value={settings.volume} onChange={(e) => studio.set({ volume: Number(e.target.value) })} /></Field>
        <Field label="Effects"><input id="effects" type="range" min={0} max={1} step={0.1} className="w-full accent-jade" aria-label="Volume of steps, fights and weather" value={settings.effects} onChange={(e) => studio.set({ effects: Number(e.target.value) })} /></Field>
        <Field label="Dice"><input id="dice" type="range" min={0} max={1} step={0.1} className="w-full accent-jade" aria-label="Volume of dice" value={settings.dice} onChange={(e) => studio.set({ dice: Number(e.target.value) })} /></Field>
        <Field label="Music"><input id="music" type="range" min={0} max={1} step={0.1} className="w-full accent-jade" aria-label="Volume of music" value={settings.music} onChange={(e) => studio.set({ music: Number(e.target.value) })} /></Field>
        <Field label="In talks"><input id="talk" type="range" min={0} max={1} step={0.1} className="w-full accent-jade" aria-label="Volume of music during conversations" title="What is left of the music during a conversation" value={settings.talk} onChange={(e) => studio.set({ talk: Number(e.target.value) })} /></Field>
        <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={settings.ducking} onChange={(e) => studio.set({ ducking: e.target.checked })} />Music steps back while somebody speaks</label>
        <Field label="Walking"><Pick label="Walking speed outside of fights" value={String(settings.haste)} onPick={(v) => studio.set({ haste: Number(v) })} options={HASTES.map((n) => ({ value: String(n), label: `${Math.round(n * 100)} %` }))} /></Field>
        <p className="text-dim">How fast the party walks outside of fights. With an enemy in sight, and on tiptoe, everybody walks at the usual pace.</p>
        <Field label="In fights"><Pick label="Movement speed in fights" value={String(settings.battle)} onPick={(v) => studio.set({ battle: v === 'same' ? v : Number(v) })} options={BATTLES.map(([value, label]) => ({ value: String(value), label }))} /></Field>
        <p className="text-dim">How fast everybody moves in a fight. Only for the eyes: nobody gets further in a turn.</p>
        <Field label="Speed"><Pick label="Speed of everything" value={String(settings.speed)} onPick={(v) => studio.set({ speed: Number(v) })} options={[{ value: '0.6', label: 'Slow' }, { value: '1', label: 'Normal' }, { value: '2', label: 'Fast' }, { value: '4', label: 'Very fast' }]} /></Field>
        <Field label="Others"><Pick label="Speed of turns you do not play" value={String(settings.others)} onPick={(v) => studio.set({ others: Number(v) })} options={[{ value: '1', label: 'Like everything' }, { value: '1.5', label: '1.5 times as fast' }, { value: '2', label: 'Twice as fast' }, { value: '4', label: '4 times as fast' }]} /></Field>
        <Field label="Fights begin"><Pick label="How the beginning of a fight is shown" value={settings.opening} onPick={(v) => studio.set({ opening: v as typeof settings.opening })} options={OVERTURES.map(([value, label]) => ({ value, label }))} /></Field>
        {studio.meets && <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={settings.stops} onChange={(e) => studio.set({ stops: e.target.checked })} />Stop when enemies come in sight</label>}
        <Field label="Rolls"><Pick label="Dice on the table" value={settings.rolls} onPick={(v) => studio.set({ rolls: v as typeof settings.rolls })} options={[{ value: 'all', label: 'Show all rolls' }, { value: 'mine', label: 'Show the rolls of my creatures' }, { value: 'off', label: 'Show none' }]} /></Field>
        {studio.hasLevels && <LevelPick studio={studio} onDone={onClose} />}
        <label className="flex items-start gap-3"><input id="grid" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.showGrid} onChange={(e) => studio.set({ showGrid: e.target.checked })} /><span>Show the grid<br /><span className="text-dim">In a fight it shows while you plan. Squares you can walk to or aim at light up either way.</span></span></label>
        <label className="flex items-start gap-3"><input id="asks-to-walk" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.asksToWalk} onChange={(e) => studio.set({ asksToWalk: e.target.checked })} /><span>Ask before walking into range<br /><span className="text-dim">When a hero has to walk before a skill or a shot, the first press shows the way and the second one goes. Off, one press does both. If somebody may strike on the way, or it leads through something bad, the game always asks.</span></span></label>
        <label className="flex items-start gap-3"><input id="team" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.showTeam} onChange={(e) => studio.set({ showTeam: e.target.checked })} /><span>Show where friends help<br /><span className="text-dim">While you plan a move: two points mark places from which you or a friend would flank, a ring those where another skill of the team works. The card beside the pointer says it either way.</span></span></label>
        <label className="flex items-start gap-3"><input id="blocked" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.showBlocked} onChange={(e) => studio.set({ showBlocked: e.target.checked })} /><span>Show closed squares while editing<br /><span className="text-dim">Where walls and furniture leave no room to stand.</span></span></label>
        <button className="btn sm:hidden" onClick={onHelp}>How to play</button>
        <button className="btn" onClick={onReports}>Error reports{studio.recorder.reports.length > 0 && ` (${studio.recorder.reports.length})`}</button>
        <details className="border-t border-line pt-3"><summary className="font-bold">Rules and license</summary>
          <p className="py-2">The program is free software under the MPL 2.0. The rules it plays by are Open Game Content under the license below.</p>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-sm text-dim">{license}</pre>
        </details>
      </div>
    </Dialog>
  )
}

const TOUCH: [string, string][] = [['Tap', 'Shows what would happen. A second tap on the same place does it'], ['Hold', 'Opens the numbers of whoever is under your finger'], ['Drag', 'Move the camera'], ['Two fingers', 'Turn the camera, closer and farther']]
const EDIT_KEYS: [string, string][] = [['Click, drag', 'Select and move'], ['Shift + drag', 'Draw a frame around several things. Drag one of them to move them all'], ['Shift + click', 'Add one more thing, or take it out'], ['Ctrl + K', 'Find anything: things, people, scenes, commands'], ['Ctrl + E', 'Files of the game: read, search and change them'], ['Ctrl + C, X, V', 'Copy, cut and put down where the pointer is, also in another scene'], ['Drag from the list', 'Put a thing where you let go'], ['Shift + click in the list', 'Hold several kinds. Chance picks one each time'], ['R', 'Turn a thing, also the one in your hand'], ['G', 'Show or hide the grid'], ['C', 'Show where the camera is, in numbers'], ['Delete', 'Remove what is selected'], ['Ctrl + D', 'Duplicate'], ['Ctrl + Z, Ctrl + Y', 'Undo, redo'], ['Ctrl + S', 'Save the scene. What you do not save is still there when you come back']]
const STUDIO_KEYS: [string, string][] = [['F2', 'Everything the story remembers, and how to change it'], ['F4', 'Choose what the next die shows, and go back to before a roll']]
const Keys = ({ keys }: { keys: [string, string][] }) => <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">{keys.map(([key, what]) => <div key={key} className="contents"><dt className="font-bold text-jade">{key}</dt><dd>{what}</dd></div>)}</dl>
const PadKeys = ({ studio }: { studio: Studio }) => (
  <>
    <h3 className="mb-1 mt-4 text-lg font-bold">Controller</h3>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-1">{BUTTONS.map(({ on, what }) => <div key={what} className="contents"><dt className="flex gap-1">{on.map((n) => <Keycap key={n} name={n} type={studio.pad.type} />)}</dt><dd>{what}</dd></div>)}</dl>
  </>
)
export function Help({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const lines = keyLines(false)
  return (
    <Dialog title="How it works" onClose={onClose}>
      {studio.pad.active && <PadKeys studio={studio} />}
      <p className="my-3">Pick something on the left and click into the scene. Select a creature to change what it wears, how it fights and who plays it. Then press Play and walk around, or Fight if the scene begins with one.</p>
      <h3 className="mb-1 text-lg font-bold">Editing</h3><Keys keys={EDIT_KEYS} />
      {(Object.keys(PLACES_OF_KEYS) as KeyPlace[]).map((place) => <div key={place}><h3 className="mb-1 mt-4 text-lg font-bold">{PLACES_OF_KEYS[place]}</h3><Keys keys={[...lines.filter((it) => it.place === place).map((it): [string, string] => [it.held ? `Hold ${it.key}` : it.key, it.what]), ...(place === 'menu' ? STUDIO_KEYS : [])]} /></div>)}
      {!studio.pad.active && <PadKeys studio={studio} />}
      <h3 className="mb-1 mt-4 text-lg font-bold">On a touch screen</h3><Keys keys={TOUCH} />
    </Dialog>
  )
}
/** How hard the game is. Counts at once, also in the middle of a game. */
function LevelPick({ studio, onDone }: { studio: Studio; onDone: () => void }) {
  const { level, levels } = studio
  const options = [...levels.map((it) => ({ value: it.id, label: it.name })), ...(level?.own ? [{ value: 'own', label: studio.levelName }] : [])]
  const pick = (id: string) => { const problem = id === 'own' ? null : studio.setLevel({ level: id }); if (problem) studio.say(problem, true) }
  const { rows } = studio.choosing()
  return (
    <>
      <Field label="Level"><Pick label="Level of difficulty" value={level?.own ? 'own' : level!.level} onPick={pick} options={options} /></Field>
      <button className="btn" onClick={() => void studio.chooseLevel()}>Look at the levels</button>
      {studio.levelDesk && <button className="btn" onClick={() => { studio.levelDesk!.show(); onDone() }}>Change the levels</button>}
      <p className="text-dim">{levelSummary(rows, levelValues(rows, content, level!))}</p>
    </>
  )
}
