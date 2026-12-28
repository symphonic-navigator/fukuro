// The page where a hero goes up a level. All thinking is done in game/level.ts; the plan waits on the desk until it is taken.
import { look, progressOf, splitChoice, type GameState, type LevelUp } from '@fukuro/rules'
import { Glyph, Heading, Plank } from '@fukuro/ui'
import { useMemo, type ReactNode } from 'react'
import { addRaise, addRank, addSpell, levelSheet, nameFor, openWords, optionsAfter, shelfName, skillsAsBefore, togglePick, withArchetype, withClass, type LevelSheet, type PickGroup, type Row } from '../game/level.ts'
import { content, type Studio } from '../studio.ts'
import { Pick, signed } from '../ui/parts.tsx'
import { Foot } from './parts.tsx'
import { Who } from './Who.tsx'

const NOTHING: LevelUp = {}
const number = (n: number): string => n.toLocaleString('en')

/** How far it is to the next level. */
export function Progress({ state, id }: { state: GameState; id: string }) {
  const { level, experience, from, next, ready } = look(state, content, (w) => progressOf(w, id))
  if (level === 0) return null
  const share = next === null ? 1 : Math.min(1, (experience - from) / Math.max(1, next - from))
  return (
    <span className="level-progress" data-ready={ready > 0 || undefined}>
      <span><b>Level {level}</b><span className="tabular-nums">{next === null ? 'the highest there is' : `${number(experience)} of ${number(next)}`}</span></span>
      <i role="meter" aria-label="Experience" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}><i style={{ width: `${share * 100}%` }} /></i>
      {ready > 0 && <b className="level-ready">{ready === 1 ? `Level ${level + 1} is ready` : `${ready} levels are ready`}</b>}
    </span>
  )
}

export function LevelPage({ studio, id }: { studio: Studio; id: string }) {
  const desk = studio.desk!
  const { state } = studio.session!.snapshot
  const creature = state.creatures[id]!
  const up = desk.plans.get(id) ?? NOTHING
  const sheet = useMemo(() => levelSheet(state, content, id, up), [state, id, up])
  if (sheet.progress.level === 0) return <div className="g-page" data-page="level"><section><Who studio={studio} /><p className="g-none">{creature.name} has no class and does not go up levels.</p></section><Foot studio={studio} plain /></div>
  const plan = (next: LevelUp) => desk.plan(id, next)
  const started = Object.keys(up).length > 0
  const calm = studio.tale?.roaming === true
  const { progress, classes, raises, picks, skills, spells } = sheet
  const left = openWords(sheet.open)
  const nothing = classes.length === 0 && raises.room + skills.room + picks.length + spells.length === 0
  const wrong = !calm ? 'Levels are taken between the fights, while the party walks around.' : started && sheet.problem ? `${sheet.problem.charAt(0).toUpperCase()}${sheet.problem.slice(1)}.` : null
  const take = () => {
    const no = studio.dress({ type: 'level-up', actor: id, ...up })
    if (no) desk.complain(no)
    else desk.plan(id, null)
  }
  return (
    <div className="g-page" data-page="level">
      <section className="level">
        <Who studio={studio} />
        <Heading sub="What it is now, and what it could become">{up.into ? `${creature.name}, level ${progress.level + 1}` : `${creature.name} goes up a level`}</Heading>
        <Progress state={state} id={id} />
        {nothing && <p className="text-lg text-dim">{progress.next === null ? 'There is nothing left to learn.' : `${number(progress.next - progress.experience)} more experience, and ${creature.name} goes up a level. Fights bring it, and so do quests, conversations, checks and discoveries.`}</p>}
        {classes.length > 0 && (
          <Part title={`Level ${progress.level + 1}: in which class?`}>
            <div className="level-cards">
              {classes.map((c, i) => (
                <Card key={c.id} name={c.name} note={c.level > 1 ? `to level ${c.level}` : 'a new class'} text={c.text} picked={up.into === c.id} start={up.into ? up.into === c.id : i === 0} onPick={() => plan(withClass(up, c.id))}>
                  {up.into === c.id && c.archetypes.map((a) => <label key={a.id} title={a.text} className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={up.archetypes?.includes(a.id) ?? false} onChange={() => plan(withArchetype(up, a.id))} />{a.name}</label>)}
                </Card>
              ))}
            </div>
          </Part>
        )}
        {raises.room > 0 && <Part title="Ability scores" left={sheet.open.raises}><Steps rows={raises.rows} room={sheet.open.raises} onStep={(row, by) => plan(addRaise(up, row.id as 'str', by))} /></Part>}
        {picks.map((group) => <Features key={JSON.stringify(group.shelf)} group={group} up={up} onPlan={plan} />)}
        {skills.room > 0 && (
          <Part title="Skills" left={sheet.open.skills} more={sheet.open.skills > 0 && <button type="button" className="btn" title="Puts the points into the skills they are best at" onClick={() => plan(skillsAsBefore(state, content, id, up))}>Go on as before</button>}>
            <Steps rows={skills.rows} room={sheet.open.skills} onStep={(row, by) => plan(addRank(up, row.id, by))} />
          </Part>
        )}
        {spells.map((group) => {
          const mine = group.rows.reduce((sum, r) => sum + r.now, 0)
          const title = group.upTo ? `Write into the spellbook: ${group.name}` : `${group.kind === 'known' ? 'New spells' : 'Spells for free slots'}: ${group.name}, ${group.level === 0 ? 'cantrips' : `level ${group.level}`}`
          return <Part key={`${group.book}${group.kind}${group.level}`} title={title} left={group.room - mine}><Steps rows={group.rows} room={group.room - mine} onStep={(row, by) => plan(addSpell(up, group, row.id, by))} /></Part>
        })}
      </section>
      <aside className="g-about">
        <h3>What changes</h3>
        <Changes sheet={sheet} />
        {left.length > 0 && <p className="text-dim">Still to choose: {left.join(', ')}. It can wait.</p>}
        {wrong && <p className="g-bad" role="status">{wrong}</p>}
        {!nothing && (
          <div className="g-acts">
            <Plank data-ui-key="y" disabled={!started || wrong !== null} title={wrong ?? ''} onClick={take}>{up.into ? `Take level ${progress.level + 1}` : 'Keep these choices'}</Plank>
            {started && <button type="button" className="btn" data-ui-key="x" onClick={() => plan(NOTHING)}>Start over</button>}
          </div>
        )}
      </aside>
      <Foot studio={studio} plain />
    </div>
  )
}
function Part({ title, left, more, children }: { title: string; left?: number; more?: ReactNode; children: ReactNode }) {
  return <section><div className="mb-1.5 flex min-h-9 flex-wrap items-center gap-x-3"><h3 className="text-lg font-bold">{title}</h3>{left !== undefined && <span className={left > 0 ? 'text-jade' : 'text-dim'}>{left > 0 ? `${left} left` : 'done'}</span>}{more && <span className="ml-auto">{more}</span>}</div>{children}</section>
}
function Card({ name, note, text, picked, problem, start, onPick, children }: { name: string; note?: string | undefined; text: string; picked: boolean; problem?: string | undefined; start?: boolean; onPick: () => void; children?: ReactNode }) {
  return (
    <div className="level-card" data-picked={picked || undefined} data-off={problem ? '' : undefined}>
      <button type="button" aria-pressed={picked} aria-disabled={Boolean(problem) || undefined} title={problem ?? text} data-ui-start={start ? '' : undefined} onClick={() => { if (!problem || picked) onPick() }}>
        <b>{name}{note && <small>{note}</small>}</b>{text && <span>{text}</span>}{problem && <em>{problem}</em>}
      </button>
      {children}
    </div>
  )
}
function Features({ group: { shelf, room, picked, options }, up, onPlan }: { group: PickGroup; up: LevelUp; onPlan: (up: LevelUp) => void }) {
  const mine = new Map(picked.map((f) => splitChoice(f)))
  const fits = options.filter((o) => mine.has(o.id) || (!o.taken && o.because.length === 0))
  const later = options.filter((o) => !mine.has(o.id) && !o.taken && o.because.length > 0)
  const card = (o: (typeof options)[number]) => {
    const after = mine.has(o.id) ? optionsAfter(content, o.id) : null
    return (
      <Card key={o.id} name={o.name} text={o.text} picked={mine.has(o.id)} problem={o.because.length > 0 ? `Needs: ${o.because.join('; ')}` : undefined} onPick={() => onPlan(togglePick(up, shelf, o.id, room, content))}>
        {after && <Pick label={`${o.name}: for what`} value={mine.get(o.id) ?? ''} options={after} onPick={(what) => onPlan(nameFor(up, shelf, o.id, what))} />}
      </Card>
    )
  }
  return (
    <Part title={shelfName(shelf)} left={room - picked.length}>
      <div className="level-cards">{fits.map(card)}</div>
      {later.length > 0 && <details className="mt-2"><summary className="py-1 text-dim">Not yet possible ({later.length})</summary><div className="level-cards pt-1">{later.map(card)}</div></details>}
    </Part>
  )
}
function Steps({ rows, room, onStep }: { rows: Row[]; room: number; onStep: (row: Row, by: 1 | -1) => void }) {
  return (
    <ul className="level-steps">
      {rows.map((row) => (
        <li key={row.id} data-new={row.now > 0 || undefined} title={row.text}>
          <span>{row.own && <Glyph name="star" size={13} title="A skill of their class" />}{row.name}</span>
          <button type="button" aria-label={`Less ${row.name}`} disabled={row.now === 0} onClick={() => onStep(row, -1)}>−</button>
          <b className="tabular-nums">{row.had + row.now}</b>
          <button type="button" aria-label={`More ${row.name}`} title={row.text} disabled={room === 0 || row.now >= row.most} onClick={() => onStep(row, 1)}>+</button>
        </li>
      ))}
    </ul>
  )
}
function Changes({ sheet: { numbers, gains } }: { sheet: LevelSheet }) {
  if (numbers.length + gains.length === 0) return <p className="text-dim">What you choose shows here what it changes.</p>
  return (
    <>
      {numbers.length > 0 && <dl>{numbers.map(({ name, before, after }) => <div key={name}><dt>{name}</dt><dd className="tabular-nums">{before} → <b>{after}</b> <span className={after > before ? 'text-jade' : 'text-[#ff9d8c]'}>{signed(after - before)}</span></dd></div>)}</dl>}
      {gains.length > 0 && <ul className="grid gap-1.5 text-[15px]">{gains.map((g) => <li key={g.name}><b>{g.name}.</b> {g.text}</li>)}</ul>}
    </>
  )
}
