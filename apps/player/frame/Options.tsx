// The options every game has. They count at once and are kept. Left and right change them, the shoulder buttons turn the pages.
import { Cap, Choice, Row } from '@fukuro/ui'
import { useState, type ReactNode } from 'react'
import { Controls } from '../../studio/src/gui/Controls.tsx'
import { AllHints } from '../../studio/src/gui/FirstHint.tsx'
import { AllWords } from '../../studio/src/gui/Notes.tsx'
import { restart } from '../../studio/src/storage.ts'
import { qualityName } from '../../studio/src/game/quality.ts'
import { afresh, BATTLES, CONFIRMS, CRITICALS, FOLLOWS, HASTES, LIGHTNINGS, MINIMAPS, REPLAYS, type Settings } from '../../studio/src/settings.ts'
import { OVERTURES } from '../../studio/src/game/overture.ts'
import { Sheet } from './Sheet.tsx'
import { useFullScreen, type Shown } from './Screens.tsx'

const TABS = ['Picture', 'Sound', 'Game', 'Controls', 'Words', 'About'] as const
type Tab = (typeof TABS)[number]
let lastTab: Tab = 'Picture'
export const SIZES = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2]
/** The next step of a row of numbers, also from one that lies between two of them. */
export const stepIn = (list: readonly number[], now: number, by: 1 | -1): number => (by > 0 ? list.find((n) => n > now + 0.001) : list.findLast((n) => n < now - 0.001)) ?? now
const LOUD = Array.from({ length: 11 }, (_, i) => i / 10)
type Flag = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]

export function Options(all: Shown & { onReports: () => void }) {
  const { studio, player, around, game, onReports } = all
  const [tab, setTab] = useState<Tab>(lastTab)
  const full = useFullScreen()
  const { settings, quality } = studio
  const { type } = studio.pad
  // Before a new game begins it asks by itself.
  const changing = studio.mode === 'play' && studio.hasLevels
  const flag = (key: Flag, name: string, note: ReactNode) => <Choice name={name} value={settings[key] ? 'Yes' : 'No'} note={note} turn={() => studio.set({ [key]: !settings[key] })} />
  const one = <K extends keyof Settings>(key: K, name: string, list: readonly (readonly [Settings[K], string])[], note?: ReactNode, first?: true) => {
    const at = Math.max(0, list.findIndex(([it]) => it === settings[key]))
    return <Choice name={name} data-first={first ? '' : undefined} value={list[at]![1]} note={note} turn={(by) => studio.set({ [key]: list[(at + by + list.length) % list.length]![0] })} />
  }
  const loud = (key: 'volume' | 'dice' | 'music' | 'talk' | 'effects', name: string, first?: true) => <Choice name={name} data-first={first ? '' : undefined} aria-valuenow={Math.round(settings[key] * 100)} data-least={settings[key] === 0 || undefined} data-most={settings[key] === 1 || undefined} turn={(by) => studio.set({ [key]: stepIn(LOUD, settings[key], by) })}><span className="g-loud">{LOUD.slice(1).map((n) => <i key={n} data-on={settings[key] >= n - 0.01 || undefined} onClick={(event) => { event.stopPropagation(); studio.set({ [key]: n }) }} />)}</span></Choice>
  return (
    <Sheet key="options" studio={studio} name="options" title="Options" wide={tab === 'Controls' ? 56 : 46} onBack={() => player.back()}>
      <div className="g-tabs" role="tablist" data-ui-skip>
        <Cap name="lb" type={type} />{TABS.map((it) => <button key={it} type="button" role="tab" tabIndex={-1} aria-selected={it === tab} data-on={it === tab || undefined} onClick={() => setTab(lastTab = it)}>{it}</button>)}<Cap name="rb" type={type} />
      </div>
      <div className="g-menu-rows" role="tabpanel" aria-label={tab} key={tab}>
        {tab === 'Picture' && (
          <>
            <Choice data-first="" name="Size of the interface" aria-valuenow={Math.round(settings.size * 100)} value={`${Math.round(settings.size * 100)} %`} data-least={settings.size <= SIZES[0]! || undefined} data-most={settings.size >= SIZES.at(-1)! || undefined} note="Everything grows with it, letters and frames." turn={(by) => studio.set({ size: stepIn(SIZES, settings.size, by) })} />
            <Row onClick={() => studio.chooseQuality()}><span className="words"><b>Quality: {studio.qualityName}{settings.quality === 'auto' && `, now ${qualityName(quality)}`}</b><small>What the picture spends, and pictures per second. Look at it, or change it</small></span></Row>
            {one('lightning', 'Lightning', LIGHTNINGS, 'For eyes that do not like flashes. Thunder is heard either way.')}
            {full && <Choice name="Full screen" value={full.on ? 'Yes' : 'No'} turn={full.turn} />}
          </>
        )}
        {tab === 'Sound' && <>{loud('volume', 'Everything, and voices', true)}{loud('effects', 'Steps, fights and weather')}{loud('music', 'Music')}{loud('talk', 'Music during conversations')}{flag('ducking', 'Step back for voices', 'Music and surroundings get quieter for a moment while somebody speaks.')}{loud('dice', 'Dice')}<p className="g-soft">In the background the game is silent and stands still.</p></>}
        {tab === 'Game' && (
          <>
            {changing && <Row data-first="" onClick={() => void studio.chooseLevel()}><span className="words"><b>Difficulty: {studio.levelName}</b><small>Of this game. Look at it, or change it</small></span></Row>}
            <Choice data-first={changing ? undefined : ''} name="Walking speed" aria-valuenow={Math.round(settings.haste * 100)} value={`${Math.round(settings.haste * 100)} %`} data-least={settings.haste <= HASTES[0]! || undefined} data-most={settings.haste >= HASTES.at(-1)! || undefined} note="Outside of fights. With an enemy in sight, and on tiptoe, everybody walks at the usual pace." turn={(by) => studio.set({ haste: stepIn(HASTES, settings.haste, by) })} />
            {one('battle', 'Movement speed in fights', BATTLES, 'Heroes and enemies. Only for the eyes: nobody gets further in a turn. "Speed of everything" comes on top.')}
            {one('speed', 'Speed of everything', [[0.6, 'Slow'], [1, 'Normal'], [2, 'Fast'], [4, 'Very fast']], 'Fights, dice and the clock of the world.')}
            {one('others', 'Turns you do not play', [[1, 'Like everything'], [1.5, '1.5 times as fast'], [2, 'Twice as fast'], [4, '4 times as fast']], 'Enemies, and heroes who play by themselves. Your own turns keep their speed.')}
            {studio.meets && flag('stops', 'Stop when enemies come in sight', 'Time stands still, and you choose: sneak up, strike first, or walk on. Once for each group.')}
            {one('opening', 'When a fight begins', OVERTURES, 'Who began it, why, and who is surprised. Any press goes on.')}
            {one('rolls', 'Rolls on the table', [['all', 'All of them'], ['mine', 'Mine'], ['off', 'None']], 'Each with what it is for and all that is added to it.')}
            {one('follow', 'In a fight the camera follows', FOLLOWS, 'With their target it moves over, and back only if it has to, so that you see where an arrow flies. On your turn it is as you left it.')}
            {one('criticals', 'Critical hits', CRITICALS, 'Time nearly stands still just before the blow lands, and the camera goes around it.')}
            {studio.looksBack && one('replay', 'Look back at a won fight', REPLAYS, 'Its best moments, and then who has done what. By itself, or from a small sign at the edge that goes away again.')}
            {one('minimap', 'Small map', MINIMAPS, 'On the road, in the corner. The float on its edge shows the way to your quest.')}
            {flag('showUses', 'Always show what can be used', 'On the road, with its name. Otherwise hold Alt, or the right stick.')}
            {flag('hints', 'Hints', 'A small card the first time something comes up. All of them stand under "Controls".')}
            {settings.hints && <Row onClick={() => studio.setHintsRead([])}><span className="words"><b>Show the hints again</b><small>Each of them comes once more</small></span></Row>}
            {one('confirms', 'Confirm moves in a fight', CONFIRMS, 'Auto: one press moves, unless it is dangerous: somebody may strike on the way, you would stand between two enemies, or the ground there hurts. Then the second press goes. Always: also before every walk that leads to a skill or a shot. Off: nobody asks, not even before fire.')}
            {flag('showGrid', 'Show the grid', 'In a fight, while you plan a move.')}
            {flag('showTeam', 'Show where friends help', 'Signs on the squares of a planned move: flanking, and skills of a team.')}
          </>
        )}
        {tab === 'Controls' && <><Controls studio={studio} /><h3>Good to know</h3><AllHints studio={studio} /></>}
        {tab === 'Words' && <><p className="g-soft">Words of the rules. In every text of the game that has them in this color, a press on them opens the same.</p><AllWords /></>}
        {tab === 'About' && (
          <>
            <p className="g-about-game"><b>{game.name}</b>, version {game.version}.<br /><span className="g-soft">Made with Fukuro {game.engine}. {around.facts.offline ? 'Everything is on this device: the game also runs without a network.' : ''}</span></p>
            <Row data-first="" onClick={onReports}><span className="words"><b>Error reports{studio.recorder.reports.length > 0 ? ` (${studio.recorder.reports.length})` : ''}</b></span></Row>
            <details><summary className="ui-row"><span className="words"><b>For testers</b></span></summary>
              <p className="g-soft">What a phone does to a game by itself now and then, at the press of a button. Nothing gets lost. More of it is under "Error reports", "Try it out".</p>
              <div className="g-acts">
                <button type="button" className="btn" disabled={player.busy} onClick={() => void player.auto().then((saved) => { if (saved) restart() })}>Save and start anew</button>
                <button type="button" className="btn" onClick={() => { void player.hide(true); setTimeout(() => void player.hide(document.hidden), 5000) }}>Five seconds in the background</button>
              </div>
            </details>
            <Licenses read={() => around.link.ask<ArrayBuffer>({ do: 'file', name: game.licenses })} />
          </>
        )}
      </div>
      {['Picture', 'Sound', 'Game'].includes(tab) && <button type="button" hidden data-ui-key="y" data-ui-words="Back to the defaults" onClick={() => studio.set(afresh(settings))} />}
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
    <details onToggle={(event) => { if (event.currentTarget.open) open() }}><summary className="ui-row"><span className="words"><b>Rules and licenses</b></span></summary>
      <pre aria-live="polite">{text}</pre>
    </details>
  )
}
