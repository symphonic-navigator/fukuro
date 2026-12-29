// The window "Difficulty" of the Studio: the levels of the game side by side, and what players may choose for one of their own.
import { levelGroups, levelSummary, tagOf, type LevelRow, type LevelTag } from '@fukuro/crpg'
import type { DraftLevel, LevelDesk } from '../level-desk.ts'
import type { Studio } from '../studio.ts'
import './levels-desk.css'

const TAGS: [LevelTag, string][] = [['easier', 'easier'], ['cleverer', 'cleverer'], ['stricter', 'stricter'], ['bigger', 'bigger numbers']]

function Head({ desk, level, first, last }: { desk: LevelDesk; level: DraftLevel; first: boolean; last: boolean }) {
  const { name, id, text } = level
  return (
    <th scope="col">
      <input className="field w-full font-bold" aria-label="Name of the level" value={name} onChange={(e) => desk.change(id, { name: e.target.value })} />
      <textarea className="field w-full text-sm font-normal" aria-label={`What players read about ${name}`} rows={3} placeholder="A sentence for players" value={text} onChange={(e) => desk.change(id, { text: e.target.value })} />
      <label className="flex items-center gap-2"><input type="radio" name="start-level" checked={desk.startsWith === id} onChange={() => desk.start(id)} />Chosen at first</label>
      <span className="flex gap-1">
        <button className="btn px-2" aria-label={`${name}: to the left`} title="To the left" disabled={first} onClick={() => desk.move(id, -1)}>←</button>
        <button className="btn px-2" aria-label={`${name}: to the right`} title="To the right" disabled={last} onClick={() => desk.move(id, 1)}>→</button>
        <button className="btn px-2" aria-label={`Copy ${name}`} onClick={() => desk.add(id)}>Copy</button>
        <button className="btn px-2" aria-label={`Remove ${name}`} disabled={first && last} onClick={() => desk.remove(id)}>Remove</button>
      </span>
    </th>
  )
}
function Line({ desk, row, levels }: { desk: LevelDesk; row: LevelRow; levels: readonly { level: DraftLevel; values: Record<string, number> }[] }) {
  const own = desk.rules['own-level']
  return (
    <tr>
      <th scope="row" title={`The setting "${row.setting}"`}>{row.name}</th>
      {levels.map(({ level, values }) => {
        const at = values[row.setting]!
        return (
          <td key={level.id} data-tag={tagOf(row, at) ?? undefined}>
            <select className="field w-full" aria-label={`${row.name}, ${level.name}`} title={row.options[at]!.text} value={at} onChange={(e) => desk.write(level.id, row, Number(e.target.value))}>
              {row.options.map((it, i) => <option key={i} value={i}>{it.name}</option>)}
            </select>
          </td>
        )
      })}
      <td><span className="flex flex-wrap gap-1" role="group" aria-label={`Players may choose: ${row.name}`}>{row.options.map((it, i) => <button key={i} className="levels-chip" aria-pressed={own && it.open} disabled={!own} title={it.text} data-tag={tagOf(row, i) ?? undefined} onClick={() => desk.offer(row, i)}>{it.name}</button>)}</span></td>
    </tr>
  )
}
export default function Levels({ studio, desk }: { studio: Studio; desk: LevelDesk }) {
  const { levels, rows, rules, missing } = desk
  const all = levels.map((level) => ({ level, values: desk.values(level) }))
  return (
    <section aria-label="Difficulty" className="panel no-keys levels-desk absolute inset-x-2 bottom-2 top-16 z-10 flex flex-col gap-2 p-3">
      <div className="flex items-center gap-2">
        <h2 className="title flex-1 text-2xl">Difficulty</h2>
        <button className="btn" onClick={() => studio.tryLevels(desk.content, desk.rules)}>See it as a player</button>
        <button className="btn" onClick={() => desk.hide()}>Close</button>
      </div>
      <p className="text-dim">The levels of this game, and what players may change. Only what you set is written down. Without a colour it is as the game was written.</p>
      <div className="min-h-0 flex-1 overflow-auto" tabIndex={0} role="region" aria-label="Levels and settings">
        <table>
          <thead>
            <tr><td />{levels.map((it, i) => <Head key={it.id} desk={desk} level={it} first={i === 0} last={i === levels.length - 1} />)}<th scope="col" className="offer">Players may choose<small className="block font-normal text-dim">For a level of their own. Click to allow or take away.</small></th></tr>
          </thead>
          {levelGroups(rows).map(({ name, rows: lines }) => (
            <tbody key={name}>
              <tr><th colSpan={levels.length + 2} scope="colgroup" className="title"><span>{name}</span></th></tr>
              {lines.map((row) => <Line key={row.setting} desk={desk} row={row} levels={all} />)}
            </tbody>
          ))}
          <tfoot><tr><th scope="row">Players read</th>{all.map(({ level, values }) => <td key={level.id} className="text-sm text-dim">{levelSummary(rows, values)}</td>)}<td /></tr></tfoot>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2" title={'They change any line of a level, and it becomes "Your own".'}><input type="checkbox" checked={rules['own-level']} onChange={(e) => desk.direct({ 'own-level': e.target.checked })} />Players can put together their own level</label>
        <label className="flex items-center gap-2">While playing<select className="field" value={rules['change-while-playing']} onChange={(e) => desk.direct({ 'change-while-playing': e.target.value as typeof rules['change-while-playing'] })}><option value="any">they can change it at any time</option><option value="easier">it can only get easier</option><option value="never">it stays as it was begun</option></select></label>
        <button className="btn" onClick={() => desk.add()}>Add a level</button>
        {missing.map((it) => <button key={it.id} className="btn" onClick={() => desk.bringBack(it.id)}>Bring back "{it.name}"</button>)}
        <p className="flex gap-3 text-sm">{TAGS.map(([tag, words]) => <span key={tag} className="levels-key" data-tag={tag}>{words}</span>)}</p>
      </div>
      {desk.news && <p role="status" className="max-h-28 overflow-y-auto break-words rounded border-l-4 border-jade bg-ground/60 px-2.5 py-1.5 text-sm">{desk.news}</p>}
      {desk.dirty && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1 text-sm text-dim">{desk.canWrite ? 'Not saved yet. "See it as a player" shows it already.' : 'Only tried out. Nothing can be saved here.'}</span>
          <button className="btn" onClick={() => desk.takeBack()}>Take back</button>
          {desk.canWrite && <button className="btn btn-main" disabled={desk.busy} title="Writes game.yaml and content/difficulties" onClick={() => void desk.save()}>Save</button>}
        </div>
      )}
    </section>
  )
}
