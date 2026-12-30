// Six floats for six abilities, and the compass of what somebody stands for.
import { ABILITIES, ABILITY_NAMES, type Ability } from '@fukuro/rules'
import { Cap, Float as Knot, hears } from '@fukuro/ui'
import { useMemo, type CSSProperties } from 'react'
import { standsWord } from '../../game/chapters.ts'
import { HIGHEST, LOWEST } from '../../game/making.ts'
import { MEANS } from '../../game/rising.ts'
import { numbersOf } from '../../game/numbers.ts'
import { signed } from '../../ui/parts.tsx'
import { capital } from './Options.tsx'
import { Compare, Detail, Head } from './parts.tsx'
import { lit, useLists, usePage } from './page.ts'

const share = (score: number) => (score - LOWEST) / (HIGHEST - LOWEST)

export function ScoresPage() {
  const { studio, making, at } = usePage()
  const { choice, left } = making
  const pad = studio.pad.active && !studio.pad.keys
  const ability = ABILITIES.find((it) => it === at) ?? null
  const price = ability && making.priceOf(ability)
  const free = making.birth.freeScores
  const more = useMemo(() => {
    if (!ability || !making.known || !making.canStep(ability, 1)) return []
    const numbers = (part: Parameters<typeof making.with>[0]) => { const { state, ids } = making.with(part); return numbersOf(state, ids[making.key]!, making.content).main }
    const before = numbers({})
    return numbers({ scores: { ...choice.scores, [ability]: choice.scores[ability] + 1 } }).flatMap((it, i) => (it.value === before[i]!.value ? [] : [{ name: it.name, from: before[i]!.value, to: it.value }]))
  }, [choice, ability])
  return (
    <>
      <Head title="Abilities">Every float begins at 10. Pull it up or let it sink: high ones cost more, and low ones give something back.</Head>
      <div className="cs-floats" role="tabpanel">
        <p className="cs-points"><b>{left}</b> {left === 1 ? 'point' : 'points'} left{free > 0 && making.gifted.length < free && <span className="cs-give"> and {free - making.gifted.length === 1 ? 'one gift' : 'two gifts'} of +2 to give: {lit(studio) ? <>go to an ability and press {pad ? <Cap name="a" type={studio.pad.type} /> : 'Enter'}</> : 'press “Give +2” below an ability'}</span>}</p>
        <div className="cs-water" style={{ '--ten': share(10) } as CSSProperties}><i className="cs-level" aria-hidden />{ABILITIES.map((it, i) => <Buoy key={it} ability={it} first={i === 0} />)}</div>
        <Detail className="cs-flat">
          {ability ? <><h3>{capital(ABILITY_NAMES[ability])}</h3><p>{MEANS[ability]}</p><div>{price === null ? <p className="g-soft">As high as it can be bought.</p> : <p className="g-soft">One more costs {price} {price === 1 ? 'point' : 'points'}.{making.known && left >= price! && more.length === 0 ? ' On its own it changes nothing yet: every second one counts.' : ''}</p>}<Compare list={more} /></div></>
            : <p className="g-soft">Up and down move a float. Left and right go to the next one.</p>}
        </Detail>
      </div>
    </>
  )
}
function Buoy({ ability, first }: { ability: Ability; first: boolean }) {
  const { studio, making, at } = usePage()
  const { choice, birth, ancestry, gifted } = making
  const [name, total, own] = [capital(ABILITY_NAMES[ability]), making.total(ability), ancestry.scores[ability] ?? 0]
  const mine = gifted.includes(ability)
  const free = birth.freeScores > 0 && making.has('species')
  return (
    <div className="cs-buoy">
      <div role="spinbutton" tabIndex={0} aria-label={name} aria-valuenow={total} aria-valuemin={LOWEST} aria-valuemax={HIGHEST} data-at={ability} data-first={first ? '' : undefined} data-ui-turn="upright" data-deed={free ? (mine ? 'Take the gift back' : 'Give +2') : ''}
        className="cs-line" style={{ '--up': share(choice.scores[ability]) } as CSSProperties} ref={hears({ 'ui-turn': (by: 1 | -1) => making.step(ability, by) })}
        onClick={({ currentTarget, clientY, detail }) => {
          // A press of a button has no place. The pointer moves the float towards itself.
          if (detail === 0) { if (free) making.gift(ability); return }
          const { top, height } = currentTarget.getBoundingClientRect()
          making.step(ability, (clientY - top) / height < 0.09 + 0.82 * (1 - share(choice.scores[ability])) ? 1 : -1)
        }}>
        <i className="cs-cord" /><span className="cs-ball"><b>{total}</b><small>{signed(Math.floor((total - 10) / 2))}</small></span>
      </div>
      <div className="cs-steps" data-ui-skip><button type="button" tabIndex={-1} aria-label={`Less ${name}`} disabled={!making.canStep(ability, -1)} onClick={() => making.step(ability, -1)}>−</button><b>{name}</b><button type="button" tabIndex={-1} aria-label={`More ${name}`} disabled={!making.canStep(ability, 1)} onClick={() => making.step(ability, 1)}>+</button></div>
      <div className="cs-gift">{free && <button type="button" data-ui-skip tabIndex={-1} data-on={mine || undefined} data-here={(lit(studio) && at === ability) || undefined} data-open={gifted.length < birth.freeScores || undefined} onClick={() => making.gift(ability)}>{!mine && lit(studio) && at === ability && !studio.pad.keys ? <Cap name="a" type={studio.pad.type} /> : <Knot on={mine} />}{mine ? 'Gifted, +2' : 'Give +2'}</button>}{own !== 0 && <span>{signed(own)} by birth</span>}</div>
    </div>
  )
}

export function StandsPage() {
  const { making, at, onward } = usePage()
  const { leap } = useLists()
  const { compass, stands, choice } = making
  const [up, across] = stands
  const said = making.has('stands')
  const looked = compass.flat().find((it) => it === at)
  return (
    <>
      <Head title="What I stand for">Where you begin. What you do later moves it.</Head>
      <div className="cs-compass" role="tabpanel">
        {up && <><span className="up">{up.high.name}</span><span className="down">{up.low.name}</span></>}{across && <><span className="left">{across.high.name}</span><span className="right">{across.low.name}</span></>}
        <div className="cs-nine" data-ui-lane style={{ '--columns': compass[0]?.length ?? 1 } as CSSProperties}>{compass.map((row, y) => row.map((it, x) => <button key={it} type="button" data-at={it} data-first={(said ? choice.alignment === it : y === Math.floor(compass.length / 2) && x === Math.floor(row.length / 2)) ? '' : undefined} data-on={(said && choice.alignment === it) || undefined} data-deed={said && choice.alignment === it ? 'Go on' : 'Choose'} onClick={() => { if (said && choice.alignment === it) return onward(); making.align(it); leap() }}><Knot on={said && choice.alignment === it} /><b>{standsWord(making, it)}</b></button>))}</div>
        <p className="cs-saying">{looked ? stands.map((it) => it.text).filter(Boolean).join(' ') : ' '}</p>
      </div>
    </>
  )
}
