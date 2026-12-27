// The options every game has. They count at once and are kept.
import { useState, type ReactNode } from 'react'
import { restart } from '../../studio/src/storage.ts'
import { DEFAULTS, type Settings } from '../../studio/src/studio.ts'
import { Controls, LIMITS, SizeSlider } from '../../studio/src/ui/dialogs.tsx'
import { Field, Pick } from '../../studio/src/ui/parts.tsx'
import { Sheet } from './Sheet.tsx'
import { FullScreen, type Shown } from './Screens.tsx'

const TABS = ['Picture', 'Sound', 'Game', 'Controls', 'About'] as const
type Tab = (typeof TABS)[number]
let lastTab: Tab = 'Picture'

export function Options(all: Shown & { onReports: () => void }) {
  const { studio, player, around, game, onReports } = all
  const [tab, setTab] = useState<Tab>(lastTab)
  const { settings, quality, stage } = studio
  const check = (key: { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings], label: string, words: ReactNode) => (
    <label className="check"><input type="checkbox" checked={settings[key]} onChange={(event) => studio.set({ [key]: event.target.checked })} /><span>{label}<br /><span className="text-dim">{words}</span></span></label>
  )
  const loud = (key: 'volume' | 'music', label: string) => <Field label={label}><input type="range" min={0} max={1} step={0.05} aria-label={label} value={settings[key]} onChange={(event) => studio.set({ [key]: Number(event.target.value) })} /></Field>
  return (
    <Sheet key="options" studio={studio} name="options" title="Options" onBack={() => player.back()}>
      <div className="tabs" role="tablist">{TABS.map((it) => <button key={it} role="tab" className="btn" aria-selected={it === tab} {...(it === tab ? { 'data-first': '' } : {})} onClick={() => setTab(lastTab = it)}>{it}</button>)}</div>
      <div className="options" role="tabpanel" aria-label={tab}>
        {tab === 'Picture' && (
          <>
            <SizeSlider studio={studio} />
            <p className="text-dim">Letters, buttons and windows. The picture of the game stays as it is.</p>
            <Field label="Quality"><Pick label="Quality" value={settings.quality} onPick={(v) => studio.set({ quality: v as Settings['quality'] })} options={[{ value: 'auto', label: `Automatic${settings.quality === 'auto' ? ` (now ${quality})` : ''}` }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }, { value: 'frugal', label: 'Frugal, for tablets' }]} /></Field>
            <p className="text-dim">Low draws fewer pixels, has plainer rock and water, and lamps cast no shadows. Frugal draws still fewer pixels and fewer lamps. Automatic makes the picture a little smaller when it stutters, and only then steps down.</p>
            <Field label="Pace"><Pick label="Pictures per second at most" value={String(settings.limit)} onPick={(v) => studio.set({ limit: Number(v) })} options={LIMITS} /></Field>
            <p className="text-dim">Fewer pictures keep a laptop quiet and a battery full.</p>
            {check('upscale', 'Upscale with FSR', 'Draws about half the pixels and enlarges them with sharp edges. Much faster.')}
            {check('showPace', 'Show pictures per second', `Drawn with ${stage?.backend ?? 'nothing yet'}.`)}
            <FullScreen />
          </>
        )}
        {tab === 'Sound' && <>{loud('volume', 'Voices, dice')}{loud('music', 'Music')}<p className="text-dim">In the background the game is silent and stands still.</p></>}
        {tab === 'Game' && (
          <>
            <Field label="Enemies"><Pick label="How clever enemies are" value={settings.difficulty} onPick={(v) => studio.set({ difficulty: v as Settings['difficulty'] })} options={[{ value: 'easy', label: 'Think less' }, { value: 'normal', label: 'Think as they are' }, { value: 'hard', label: 'Think better' }]} /></Field>
            <Field label="Speed"><Pick label="Speed" value={String(settings.speed)} onPick={(v) => studio.set({ speed: Number(v) })} options={[{ value: '0.6', label: 'Slow' }, { value: '1', label: 'Normal' }, { value: '2', label: 'Fast' }, { value: '4', label: 'Very fast' }]} /></Field>
            <Field label="Dice"><Pick label="Dice on the table" value={settings.dice} onPick={(v) => studio.set({ dice: v as Settings['dice'] })} options={[{ value: 'mine', label: 'Show my rolls' }, { value: 'all', label: 'Show all rolls' }, { value: 'off', label: 'Show none' }]} /></Field>
            {check('karmic', 'Karmic dice', 'After a streak of bad rolls the next ones are kinder. Counts from the next new game.')}
            {check('follow', 'The camera follows', 'In a fight it goes along with whoever acts.')}
            {check('showGrid', 'Show the grid', 'In a fight, while you plan a move.')}
          </>
        )}
        {tab === 'Controls' && <Controls studio={studio} />}
        {tab === 'About' && (
          <>
            <p><b>{game.name}</b>, version {game.version}.<br /><span className="text-dim">Made with Fukuro {game.engine}. {around.facts.offline ? 'Everything is on this device: the game also runs without a network.' : ''}</span></p>
            <div className="flex flex-wrap gap-2"><button className="btn" onClick={onReports}>Error reports{studio.recorder.reports.length > 0 ? ` (${studio.recorder.reports.length})` : ''}</button></div>
            <details><summary className="btn">For testers</summary>
              <p className="py-2 text-dim">What a phone does to a game by itself now and then, at the press of a button. Nothing gets lost. More of it is under "Error reports", "Try it out".</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn" disabled={player.busy} onClick={() => void player.auto().then((saved) => { if (saved) restart() })}>Save and start anew</button>
                <button className="btn" onClick={() => { void player.hide(true); setTimeout(() => void player.hide(document.hidden), 5000) }}>Five seconds in the background</button>
              </div>
            </details>
            <Licenses read={() => around.link.ask<ArrayBuffer>({ do: 'file', name: game.licenses })} />
          </>
        )}
      </div>
      {['Picture', 'Sound', 'Game'].includes(tab) && <button className="btn reset" onClick={() => studio.set(DEFAULTS)}>Back to the defaults</button>}
    </Sheet>
  )
}
/** Read only when somebody wants to: it is long. */
function Licenses({ read }: { read: () => Promise<ArrayBuffer> }) {
  const [text, setText] = useState('Loading')
  const [asked, setAsked] = useState(false)
  const open = () => {
    if (asked) return
    setAsked(true)
    read().then((bytes) => setText(new TextDecoder().decode(bytes)), () => { setText('The licenses cannot be reached at the moment. Close this and open it again.'); setAsked(false) })
  }
  return (
    <details onToggle={(event) => { if (event.currentTarget.open) open() }}><summary className="btn">Rules and licenses</summary>
      <pre aria-live="polite">{text}</pre>
    </details>
  )
}
