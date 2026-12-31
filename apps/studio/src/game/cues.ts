// What happened, as a small film: rule events become steps for the stage.
import { checkKind, look, type Action, type Content, type GameEvent, type GameState } from '@fukuro/rules'
import { isSerious, veilWords } from '@fukuro/crpg'
import type { Cue, CueSound } from '@fukuro/render'
import { actorOf, downAt, heightAt, isAgainst } from './looks.ts'
import { blowSounds, castSounds, fallSounds, magicSounds } from './noises.ts'

/** With what is heard with it. Nothing to hear leaves the cue as it is. */
const heard = <T extends Cue>(cue: T, sounds: CueSound[]): T => (sounds.length > 0 ? { ...cue, sounds } : cue)
/** Nobody walks there. */
const FLUNG: ReadonlySet<string> = new Set(['pushed', 'placed', 'falls', 'slips', 'lifted', 'jumps'] satisfies Extract<GameEvent, { type: 'moved' }>['kind'][])
/** What is neither a kind of damage nor a school. */
const WORDS: Record<string, string> = { light: '#fff0b0', good: '#fff0b0', healing: '#ffe9a0', fear: '#a05ad6' }
const PLAIN = '#dfe6ff'
export const colorOfAction = (action: Action, content: Content): string => {
  const words = [...action.damage.map((d) => d.type), ...(action.spell?.descriptors ?? []), ...(action.heal ? ['healing'] : [])]
  const colors = words.map((word) => content.damageType(word)?.color ?? WORDS[word])
  return colors.find((it) => it !== undefined) ?? (action.spell && content.school(action.spell.school)?.color) ?? PLAIN
}
const middle = (squares: string[]) => {
  const points = squares.map((key) => key.split(',').map(Number) as [number, number])
  return { x: points.reduce((sum, [x]) => sum + x, 0) / points.length + 0.5, y: points.reduce((sum, [, y]) => sum + y, 0) / points.length + 0.5 }
}

export function cuesFor(events: GameEvent[], after: GameState, content: Content): Cue[][] {
  return look(after, content, (w) => {
    const steps: Cue[][] = []
    const add = (...cues: Cue[]) => { if (cues.length > 0) steps.push(cues) }
    const high = ([key]: string[]) => { const height = after.encounter?.map.heights?.[key!]; return height ? { height } : {} }
    const gone = (id: string) => !after.creatures[id]
    const effect = (who: string, action: Action, targets: string[], squares: string[]) => {
      const color = colorOfAction(action, content)
      const others = targets.filter((id) => id !== who)
      add(heard({ type: 'cast', who, color }, castSounds(action)))
      if (squares.length > 0) {
        if (action.target.kind === 'burst' && action.target.range !== 0) add({ type: 'projectile', from: who, to: { ...middle(squares), ...high(squares) }, look: 'orb', color })
        add(heard({ type: 'burst', squares, color, ...high(squares) }, magicSounds(action, 0)))
      } else if (others.length > 0 && (action.attack || action.shots !== undefined || action.damage.length > 0)) {
        const shape = action.attack ? 'ray' : 'orb'
        // Three at once are enough to hear that there are many.
        add(...others.map((to, i): Cue => heard({ type: 'projectile', from: who, to, look: shape, color }, i < 3 ? magicSounds(action, 1) : [])))
      } else if (targets.length > 0) add(...targets.map((id, i): Cue => heard({ type: 'flash', who: id, color }, i < 1 ? magicSounds(action, 0) : [])))
    }
    const placeOf = (thing: string) => { const squares = after.encounter?.fixtures[thing]?.squares ?? ['0,0']; return { ...middle(squares), ...high(squares) } }
    const word = (who: string, text: string, tone: Extract<Cue, { type: 'text' }>['tone']): Cue => ({ type: 'text', who, text, tone })

    for (const event of events) {
      switch (event.type) {
        case 'turn': add({ type: 'focus', who: event.who }); break
        case 'moved':
          add({ type: 'move', who: event.who, to: { ...downAt(after, event.to), ...heightAt(after, event.to) }, push: FLUNG.has(event.kind ?? '') })
          break
        case 'attack': {
          const weapon = after.items[event.weapon]
          const thrown = weapon && event.ranged && content.item(weapon.base).weapon?.melee
          const { strike, flight } = blowSounds(w, event)
          add(heard({ type: 'strike', who: event.attacker, target: event.target, style: event.ranged && !thrown ? 'shoot' : event.weapon.startsWith('natural') ? 'bite' : 'swing' }, strike))
          if (event.ranged) add(heard({ type: 'projectile', from: event.attacker, to: event.target, look: weapon && /crossbow/.test(weapon.base) ? 'bolt' : 'arrow', color: '#d8c7a0' }, flight))
          if (event.outcome === 'miss') add({ type: 'dodge', who: event.target }, word(event.target, 'miss', 'miss'))
          else if (event.outcome === 'concealed' || event.outcome === 'negated') add(word(event.target, event.veil && event.outcome === 'concealed' ? `${veilWords(event.veil.why, content).lost}, ${event.veil.chance}%` : 'blocked', 'miss'))
          else if (event.outcome === 'critical') add(word(event.target, 'critical', 'critical'))
          break
        }
        case 'damage':
          if (event.parts.length === 0) break
          add({ type: 'hurt', who: event.target }, word(event.target, String(event.amount), event.amount === 0 ? 'miss' : event.critical ? 'critical' : 'harm'), { type: 'health', who: event.target, health: share(event.hp, event.target) })
          break
        case 'heal':
          if (event.amount > 0) add({ type: 'flash', who: event.target, color: WORDS['healing']! }, word(event.target, `+${event.amount}`, 'heal'), { type: 'health', who: event.target, health: share(event.hp, event.target) })
          break
        case 'save': add(word(event.saver, event.success ? 'saved' : 'fails to resist', event.success ? 'good' : 'info')); break
        case 'check': add(word(event.actor, `${checkKind(content, event.check)?.name ?? event.check} ${event.success ? 'succeeds' : 'fails'}`, event.success ? 'good' : 'miss')); break
        case 'found': {
          // The place lights up and the camera shows it, so that nobody has to look for what has been found.
          const mine = after.creatures[event.who]?.side === 'heroes'
          const color = after.zones[event.secret]?.trap ? '#ff6a3c' : '#ffd98a'
          const at = { x: event.at.x + 0.5, y: event.at.y + 0.5, ...heightAt(after, event.at) }
          add(word(event.who, `finds: ${event.name}`, 'good'), ...(mine ? [heard({ type: 'gleam', who: event.who, color, at }, [{ at: 0, names: ['found'] }])] : []))
          break
        }
        case 'searched': if (event.found.length === 0) add(word(event.who, 'finds nothing', 'miss')); break
        case 'applied': {
          const feature = content.feature(event.feature)
          // On an enemy it is good news, and nothing to be warned of.
          const alarm = isSerious(feature) && !gone(event.target) && !isAgainst(w, w.creature(event.target))
          if (feature.kind === 'condition') add(word(event.target, alarm ? feature.name : feature.name.toLowerCase(), alarm ? 'grave' : 'info'))
          if (event.feature === 'feature.prone' || event.feature === 'feature.asleep') add({ type: 'posture', who: event.target, posture: event.feature === 'feature.prone' ? 'prone' : 'lying' })
          break
        }
        case 'removed': if ((event.feature === 'feature.prone' || event.feature === 'feature.asleep') && !gone(event.target) && w.isUp(event.target)) add({ type: 'posture', who: event.target, posture: 'standing' }); break
        case 'immune': add(word(event.target, 'immune', 'miss')); break
        case 'resisted': add(word(event.target, 'resists', 'good')); break
        case 'ability-damage': add(word(event.target, `${event.ability.toUpperCase()} −${event.amount}`, 'harm')); break
        case 'dropped': add(heard({ type: 'posture', who: event.who, posture: 'lying' }, fallSounds(w, event.who))); break
        case 'died': add(heard({ type: 'posture', who: event.who, posture: 'dead' }, fallSounds(w, event.who))); break
        case 'joined': {
          const at = event.at ?? after.encounter?.positions[event.who]
          if (at && !gone(event.who) && event.who !== event.by) add({ type: 'appear', actor: actorOf(w, event.who, at) })
          break
        }
        case 'not-free': {
          const words = { flees: 'runs away', comes: 'has to go there', berserk: 'strikes blindly', serves: `obeys ${w.state.creatures[event.by]?.name ?? 'somebody'}`, befriended: 'stands aside' }
          add(word(event.who, words[event.kind], after.creatures[event.who]?.side === 'heroes' ? 'harm' : 'info'))
          break
        }
        case 'lost': add({ type: 'focus', who: event.who }); add({ type: 'flash', who: event.who, color: '#c77dff' }, word(event.who, event.main ? 'loses their hold' : 'is lost', 'critical')); break
        case 'left': add({ type: 'vanish', who: event.who }); break
        case 'cast': effect(event.caster, content.action(event.spell), event.targets, event.squares); break
        case 'used': {
          const action = content.action(event.action)
          if (action.toggle || action.handler === 'strike') add(word(event.actor, action.name, 'info'))
          else effect(event.actor, action, event.targets, event.squares)
          break
        }
        case 'reacted': if (event.cost !== 'opportunity' && event.cost !== 'readied') add(word(event.who, event.name, 'info')); break
        case 'countered': {
          const color = colorOfAction(content.action(event.with), content)
          add(heard({ type: 'cast', who: event.by, color }, castSounds(content.action(event.with))))
          add({ type: 'projectile', from: event.by, to: event.caster, look: 'orb', color })
          add({ type: 'flash', who: event.caster, color }, word(event.caster, 'countered', after.creatures[event.caster]?.side === 'heroes' ? 'harm' : 'good'))
          break
        }
        case 'operated': add({ type: 'turn', who: event.who, to: placeOf(event.thing) }, word(event.who, event.name, 'info')); break
        case 'smashed': add({ type: 'turn', who: event.who, to: placeOf(event.thing) }); add(heard({ type: 'cast', who: event.who, color: '#d8c7a0', at: placeOf(event.thing) }, [{ at: 0.5, names: [event.hit ? 'smash' : 'swing-heavy'] }]), word(event.who, event.hit ? event.amount > 0 ? `${event.amount}` : 'no scratch' : 'miss', event.hit && event.amount > 0 ? 'good' : 'miss')); break
        case 'broken': add(heard({ type: 'burst', squares: after.encounter?.fixtures[event.thing]?.squares ?? [], color: '#c9a36a', ...high(after.encounter?.fixtures[event.thing]?.squares ?? []) }, [{ at: 0, names: ['break'] }])); break
        case 'zone': {
          const kind = event.gone ? undefined : after.instances[`${event.zone}/effect`]?.feature
          const look = kind?.startsWith('ground.') ? (content.ground(kind) as { look?: Record<string, unknown> }).look : undefined
          if (typeof look?.['arrives'] === 'string') add(heard({ type: 'burst', squares: event.squares, color: String(look['color'] ?? '#ff9e30'), ...high(event.squares) }, [{ at: 0, names: [`ground-${look['arrives']}`, 'ground'] }]))
          break
        }
        case 'trap':
          if (event.change === 'sprung') add(heard({ type: 'burst', squares: event.squares, color: '#e0602c', ...high(event.squares) }, [{ at: 0, names: ['trap'] }]))
          if (event.who && event.change !== 'armed') add(word(event.who, event.change === 'sprung' ? `sets off: ${event.name}` : `disarms: ${event.name}`, event.change === 'sprung' ? 'harm' : 'good'))
          break
        case 'trap-attack': if (event.outcome === 'miss') add({ type: 'dodge', who: event.target }, word(event.target, 'miss', 'miss')); break
        case 'work': {
          const name = event.action ? content.action(event.action).name : after.encounter?.fixtures[event.thing ?? '']?.name ?? 'Work'
          if (event.change !== 'done') add(word(event.who, event.change === 'lost' ? `${name}: broken off` : `${name}, ${event.of - event.left + 1} of ${event.of}`, event.change === 'lost' ? 'miss' : 'info'))
          break
        }
        default:
      }
    }
    return walks(steps)

    function share(hp: number, id: string): number {
      if (gone(id)) return 0
      const max = w.stat(id, 'hp').total
      return max <= 0 ? 0 : Math.max(0, Math.min(1, hp / max))
    }
  })
}

/** Steps in a row by one creature become one walk. */
function walks(steps: Cue[][]): Cue[][] {
  const result: Cue[][] = []
  for (const step of steps) {
    const [now, before] = [step[0]!, result.at(-1)?.[0]]
    const goesOn = step.length === 1 && result.at(-1)?.length === 1 && now.type === 'move' && before?.type === 'move' && now.who === before.who && !now.push && !before.push
    if (goesOn) result[result.length - 1] = [{ ...now, through: [...(before.through ?? []), before.to] }]
    else result.push(step)
  }
  return result
}
