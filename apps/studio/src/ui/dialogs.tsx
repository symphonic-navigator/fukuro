import license from 'virtual:rules-license'
import { LOOK_CHOICES } from './code.tsx'
import { LEAST_CALM } from '@fukuro/render'
import { levelSummary, levelValues } from '@fukuro/crpg'
import { content, type Studio } from '../studio.ts'
import { useRef, useState, type SyntheticEvent } from 'react'
import { Keycap } from '@fukuro/ui'
import { BUTTONS } from '../gui/Controls.tsx'
import { Dialog, Field, Pick } from './parts.tsx'

/** Pictures a second at most. */
export const LIMITS = [{ value: '0', label: 'As many as the screen shows' }, { value: '60', label: '60 a second' }, { value: '30', label: '30 a second, quiet and cool' }]
/** How much faster than usual the party walks outside of fights. */
export const HASTES = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3]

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
        <Field label="Picture"><Pick label="Picture quality" value={settings.quality} onPick={(v) => studio.set({ quality: v as typeof settings.quality })} options={[{ value: 'auto', label: `Automatic${settings.quality === 'auto' ? ` (now ${quality})` : ''}` }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }, { value: 'frugal', label: 'Frugal, for tablets' }]} /></Field>
        <p className="text-dim">Low draws fewer pixels and has plainer rock and water and no lamp shadows. Frugal draws still fewer pixels and fewer lamps. Automatic makes the picture a little smaller when it stutters, and only then steps down. Drawn with {stage?.backend ?? 'nothing yet'}.</p>
        <Field label="Pace"><Pick label="Pictures per second at most" value={String(settings.limit)} onPick={(v) => studio.set({ limit: Number(v) })} options={LIMITS} /></Field>
        <label className="flex items-start gap-3"><input id="calm" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.calm} onChange={(e) => studio.set({ calm: e.target.checked })} /><span>Half the pictures behind windows<br /><span className="text-dim">While a window or a conversation is open, the scene is drawn half as often as in the last minute, but at least {LEAST_CALM} times a second. The graphics chip has more time for the interface.</span></span></label>
        <Field label="Look"><Pick label="Look of the picture" value={settings.look} onPick={(look) => studio.set({ look })} options={[{ value: '', label: 'As the scene says' }, { value: 'none', label: 'Always the usual one' }, ...LOOK_CHOICES]} /></Field>
        <label className="flex items-start gap-3"><input id="upscale" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.upscale} onChange={(e) => studio.set({ upscale: e.target.checked })} /><span>Upscale with FSR 1<br /><span className="text-dim">Draws about half the pixels or fewer and enlarges them with sharp edges.</span></span></label>
        <label className="flex items-start gap-3"><input id="pace" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.showPace} onChange={(e) => studio.set({ showPace: e.target.checked })} /><span>Show pictures per second<br /><span className="text-dim">With the pixels drawn, the graphics interface and the time the program needs.</span></span></label>
        <Field label="Sound"><input id="volume" type="range" min={0} max={1} step={0.1} className="w-full accent-jade" aria-label="Volume of voices and dice" value={settings.volume} onChange={(e) => studio.set({ volume: Number(e.target.value) })} /></Field>
        <Field label="Music"><input id="music" type="range" min={0} max={1} step={0.1} className="w-full accent-jade" aria-label="Volume of music" value={settings.music} onChange={(e) => studio.set({ music: Number(e.target.value) })} /></Field>
        <Field label="Walking"><Pick label="Walking speed outside of fights" value={String(settings.haste)} onPick={(v) => studio.set({ haste: Number(v) })} options={HASTES.map((n) => ({ value: String(n), label: `${Math.round(n * 100)} %` }))} /></Field>
        <p className="text-dim">How fast the party walks outside of fights. With an enemy in sight, and on tiptoe, everybody walks at the usual pace.</p>
        <Field label="Speed"><Pick label="Speed of everything" value={String(settings.speed)} onPick={(v) => studio.set({ speed: Number(v) })} options={[{ value: '0.6', label: 'Slow' }, { value: '1', label: 'Normal' }, { value: '2', label: 'Fast' }, { value: '4', label: 'Very fast' }]} /></Field>
        <Field label="Dice"><Pick label="Dice on the table" value={settings.rolls} onPick={(v) => studio.set({ rolls: v as typeof settings.rolls })} options={[{ value: 'all', label: 'Show all rolls' }, { value: 'mine', label: 'Show the rolls of my creatures' }, { value: 'off', label: 'Show none' }]} /></Field>
        {studio.hasLevels && <LevelPick studio={studio} onDone={onClose} />}
        <label className="flex items-start gap-3"><input id="grid" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.showGrid} onChange={(e) => studio.set({ showGrid: e.target.checked })} /><span>Show the grid<br /><span className="text-dim">In a fight it shows while you plan. Squares you can walk to or aim at light up either way.</span></span></label>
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

const KEYS: [string, string][] = [
  ['Drag, W A S D', 'Move the camera'], ['Right drag, middle drag, Ctrl + drag, Q E', 'Turn the camera. If your browser has mouse gestures, the right button belongs to them: use one of the others'], ['C', 'While building: show where the camera is, in numbers'], ['Wheel, pinch', 'Closer and farther'],
  ['Click', 'Walk there, strike them, or whatever is armed. In a fight, one square and nothing else is a 5-foot step: it takes no action, and nobody can strike'], ['1 to 0', 'First row of the belt; with Shift the second row. Hold C or X for the wheel of skills'], ['Tab', 'Next hero; whoever can act now takes over'], ['B', 'The book: map, journal, hero, gear, skills, spells and camp. M, J, H, I, K, U and N open their page. Hold R for all of them on a wheel'], ['L', 'Combat log'], ['Double click or drag an item', 'Put it on, or back into the bag. Pointing at it tries it on, a click keeps it in view'], ['Drag a skill', 'Move it to another place of the wheel or the belt; outside of them it goes away'], ['Space', 'End the turn, or skip what is playing'], ['P', 'Score: write the turn down, then play it. There Space plays, Escape takes the last note back, Delete removes the chosen one'], ['Enter', 'Send off a spell with fewer targets'], ['Escape, right click', 'Take back the last target or put the spell away'], ['F', 'Look at the one whose turn it is'], ['G', 'Show or hide the grid'],
]
const TOUCH: [string, string][] = [['Tap', 'Shows what would happen. A second tap on the same place does it'], ['Hold', 'Opens the numbers of whoever is under your finger'], ['Drag', 'Move the camera'], ['Two fingers', 'Turn the camera, closer and farther']]
const EDIT_KEYS: [string, string][] = [['Click, drag', 'Select and move'], ['Shift + drag', 'Draw a frame around several things. Drag one of them to move them all'], ['Shift + click', 'Add one more thing, or take it out'], ['Ctrl + K', 'Find anything: things, people, scenes, commands'], ['Ctrl + E', 'Files of the game: read, search and change them'], ['Ctrl + C, X, V', 'Copy, cut and put down where the pointer is, also in another scene'], ['R', 'Turn a thing'], ['G', 'Show or hide the grid'], ['Delete', 'Remove what is selected'], ['Ctrl + D', 'Duplicate'], ['Ctrl + Z, Ctrl + Y', 'Undo, redo'], ['Ctrl + S', 'Save the scene. What you do not save is still there when you come back']]
const STORY_KEYS: [string, string][] = [['Click', 'Walk there, talk to them, use a door or a lever, open a chest, search the fallen, have a look at the golden marks'], ['Tab', 'Another hero goes first and does the talking'], ['1 to 0', 'Use a skill of whoever goes first; with Shift the second row. Hold C for the wheel of skills. In a conversation: give this answer'], ['Space', 'Read on, go on, or skip what is playing'], ['Escape', 'Walk away from a conversation'], ['B', 'The book: map, journal, hero, gear, skills, spells and camp. M, J, H, I, K, U and N open their page. Hold R for all of them on a wheel'], ['In a window', 'Arrows or W A S D move the light, Enter presses, Q and E turn the page, Tab takes the next hero, Escape goes back. Z takes back a deal, or a change of your spells'], ['X, then click', 'Attack somebody'], ['Enter', 'Send off a spell for fewer than it could reach'], ['Hold O', 'Orders for the whole party on a wheel: attack, sneak, rounds, wait, and the shape they walk in'], ['V', 'Sneak'], ['T', 'Walk in rounds, as in a fight']]
const Keys = ({ keys }: { keys: [string, string][] }) => <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">{keys.map(([key, what]) => <div key={key} className="contents"><dt className="font-bold text-jade">{key}</dt><dd>{what}</dd></div>)}</dl>
const PadKeys = ({ studio }: { studio: Studio }) => (
  <>
    <h3 className="mb-1 mt-4 text-lg font-bold">Controller</h3>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-1">{BUTTONS.map(({ on, what }) => <div key={on.join()} className="contents"><dt className="flex gap-1">{on.map((n) => <Keycap key={n} name={n} type={studio.pad.type} />)}</dt><dd>{what}</dd></div>)}</dl>
  </>
)
export function Help({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  return (
    <Dialog title="How it works" onClose={onClose}>
      {studio.pad.active && <PadKeys studio={studio} />}
      <p className="my-3">Pick something on the left and click into the scene. Select a creature to change what it wears, how it fights and who plays it. Then press Play and walk around, or Fight if the scene begins with one.</p>
      <h3 className="mb-1 text-lg font-bold">Editing</h3><Keys keys={EDIT_KEYS} />
      <h3 className="mb-1 mt-4 text-lg font-bold">Fighting</h3><Keys keys={KEYS} />
      <h3 className="mb-1 mt-4 text-lg font-bold">Walking around</h3><Keys keys={[...STORY_KEYS, ['F2', 'Everything the story remembers, and how to change it'], ['F4', 'Choose what the next die shows, and go back to before a roll']]} />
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
