// What happened, as a small film: rule events become steps for the stage.
import { auraReach, checkKind, look, naturalAttack, sees, space, weaponKind, withEnergy, type Action, type Content, type GameEvent, type GameState } from '@fukuro/rules'
import { isSerious, veilWords } from '@fukuro/crpg'
import type { Cue, CueSound, Staging } from '@fukuro/render'
import { actorOf, criesOf, downAt, endOn, heightAt, isAgainst } from './looks.ts'
import { blowSounds, burntSounds, castSounds, fallSounds, magicSounds } from './noises.ts'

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
const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]!)
const middle = (squares: string[]) => {
  const points = squares.map((key) => key.split(',').map(Number) as [number, number])
  return { x: points.reduce((sum, [x]) => sum + x, 0) / points.length + 0.5, y: points.reduce((sum, [, y]) => sum + y, 0) / points.length + 0.5 }
}

/** How long everything waits, in seconds: when a hero goes down, and when a boss does. */
const [FELL, BOSS] = [1.8, 3]
/** How far the wave of something runs that goes over the whole map, in squares. */
const [NEAREST, FARTHEST] = [4, 24]
/** `critical`: how critical hits are shown, if not as the player has chosen, such as when somebody looks at a fight again. */
export function cuesFor(events: GameEvent[], after: GameState, content: Content, { critical }: { critical?: Staging } = {}): Cue[][] {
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
    // The color says whether it is good for the party, whoever it happens to.
    const ours = (who: string) => !gone(who) && !isAgainst(w, w.creature(who))
    const news = (who: string, text: string, good: boolean) => word(who, text, good === ours(who) ? 'good' : 'bad')
    // Several who go down at once share one moment.
    const fallen = [...new Set(events.flatMap((e) => (e.type === 'dropped' || e.type === 'died' ? [e.who] : [])))]
    const heroes = fallen.filter((id) => after.party.some((m) => m.creature === id))
    const names = heroes.map((id) => w.name(id))
    const dead = heroes.length > 0 && heroes.every((id) => after.creatures[id]?.dead)
    const told = new Set<string>()
    const momentOf = (who: string): Cue[] => {
      const { definition } = w.creature(who)
      if (heroes.includes(who)) {
        if (told.has('heroes')) return []
        told.add('heroes')
        const all = listed(names)
        return [heard({ type: 'moment', who, kind: 'fell', title: dead ? `${all} ${names.length > 1 ? 'are' : 'is'} dead` : `${all} ${names.length > 1 ? 'go' : 'goes'} down`, sub: '', seconds: FELL, slow: 0.5 }, [{ at: 0, names: ['hero-down'] }])]
      }
      if (!definition || told.has(who) || !content.creature(definition).boss || !isAgainst(w, w.creature(who))) return []
      told.add(who)
      return [heard({ type: 'moment', who, kind: 'boss', title: content.creature(definition).name, sub: 'has fallen', seconds: BOSS, slow: 0.25 }, [{ at: 0, names: ['boss-down'] }])]
    }

    /** Going down, or what the ground makes of it. */
    const falls = (who: string, posture: 'lying' | 'dead') => {
      const there = after.encounter?.positions[who] && endOn(after, content, space.squaresOf(w, who).map(space.keyOf))
      if (!there) return add(heard({ type: 'posture', who, posture }, fallSounds(w, who)), ...momentOf(who))
      const [cries, stays] = [criesOf(w.creature(who), content), posture === 'lying' || after.party.some((m) => m.creature === who)]
      add(heard({ type: 'burnt', who, ...(stays ? { stays: posture } : {}), ...(cries ? { cries } : {}) }, burntSounds()))
      add(...momentOf(who))
    }
    // What has become of them all, said once, after the last of them has fallen.
    const end = events.findLast((e) => e.type === 'dropped' || e.type === 'died')
    const fates = (): Cue[] => {
      const there = fallen.filter((id) => !gone(id))
      const [friends, foes] = [there.filter(ours), there.filter((id) => !ours(id) && !told.has(id))]
      const by = [...new Set(events.flatMap((e) => ((e.type === 'dropped' || e.type === 'died') && foes.includes(e.who) ? [e.by] : [])))]
      const [killer] = by
      const died = foes.every((id) => after.creatures[id]!.dead)
      const counted = Object.entries(Object.groupBy(foes.map((id) => w.name(id)), (name) => name)).map(([name, all]) => (all!.length > 1 ? `${all!.length} × ${name}` : name))
      // Whoever did it is named only if it was one, and not the fallen themselves.
      const deed = by.length === 1 && !gone(killer!) && !foes.includes(killer!) ? `${w.name(killer!)} has ${died ? 'slain' : 'felled'}` : died ? 'Slain' : 'Down'
      const sad = ([true, false] as const).flatMap((dead): Cue[] => {
        const all = friends.filter((id) => after.creatures[id]!.dead === dead)
        return all.length > 0 ? [{ type: 'fate', who: all[0]!, kind: 'lost', title: '', text: `${listed(all.map((id) => w.name(id)))} ${all.length > 1 ? 'are' : 'is'} ${dead ? 'dead' : 'dying'}` }] : []
      })
      return [...(foes.length > 0 ? [{ type: 'fate', who: foes[0]!, kind: 'slain', title: deed, text: counted.join(', ') } as const] : []), ...sad]
    }

    for (const event of events) {
      switch (event.type) {
        case 'turn': add({ type: 'focus', who: event.who }); break
        case 'moved':
          add({ ...(event.kind === 'charge' ? { sounds: [{ at: 0, names: ['rush'] }] } : {}), type: 'move', who: event.who, to: { ...downAt(after, event.to), ...heightAt(after, event.to) }, push: FLUNG.has(event.kind ?? ''), ...(event.kind === 'charge' ? { rush: true } : {}) })
          break
        case 'attack': {
          const weapon = after.items[event.weapon]
          const thrown = weapon && event.ranged && content.item(weapon.base).weapon?.melee
          const { strike, flight } = blowSounds(w, event)
          // One on the way of somebody who runs past must not hold them up for long.
          const staged = event.outcome === 'critical' ? { staged: critical ?? (event.opportunity ? 'near' as const : 'usual' as const) } : {}
          const clip = after.creatures[event.attacker] && naturalAttack(w, event.attacker, event.weapon)?.look?.['clip']
          add(heard({ type: 'strike', who: event.attacker, target: event.target, style: event.ranged && !thrown ? 'shoot' : event.weapon.startsWith('natural') ? 'bite' : 'swing', ...(typeof clip === 'string' ? { clip } : {}), ...(event.charge ? { rush: true } : {}), ...(event.ranged ? {} : staged) }, strike))
          if (event.ranged) add(heard({ type: 'projectile', from: event.attacker, to: event.target, look: weapon && /crossbow/.test(weaponKind(content, weapon.base)) ? 'bolt' : 'arrow', color: '#d8c7a0', ...staged }, flight))
          if (event.outcome === 'miss') add({ type: 'dodge', who: event.target }, word(event.target, 'miss', 'miss'))
          else if (event.outcome === 'concealed' || event.outcome === 'negated') add(word(event.target, event.veil && event.outcome === 'concealed' ? `${veilWords(event.veil.why, content).lost}, ${event.veil.chance}%` : 'blocked', 'miss'))
          else if (event.outcome === 'critical') add(word(event.target, 'critical', 'critical'))
          break
        }
        case 'damage':
          if (event.parts.length === 0) break
          add({ type: 'hurt', who: event.target }, word(event.target, String(event.amount), event.amount === 0 ? 'miss' : ours(event.target) ? (event.critical ? 'wound' : 'harm') : event.critical ? 'critical' : 'dealt'), { type: 'health', who: event.target, health: share(event.hp, event.target) })
          break
        case 'heal':
          if (event.amount > 0) add({ type: 'flash', who: event.target, color: WORDS['healing']! }, word(event.target, `+${event.amount}`, 'heal'), { type: 'health', who: event.target, health: share(event.hp, event.target) })
          break
        case 'save': add(news(event.saver, event.success ? 'saved' : 'fails to resist', event.success)); break
        case 'note':
          // A spell is gone for nothing, and which one it was.
          if (event.data['lost'] === true && content.has(event.feature)) add(heard({ type: 'flash', who: event.who, color: '#6b6474' }, [{ at: 0, names: ['spell-lost'] }]), word(event.who, `${content.action(event.feature).name} lost`, ours(event.who) ? 'grave' : 'good'))
          break
        case 'check':
          if (event.check === 'bull-rush' && event.target && !gone(event.target)) add(heard({ type: 'shove', who: event.actor, target: event.target }, [{ at: 0, names: ['rush', 'swing-heavy'] }]))
          add(word(event.actor, `${checkKind(content, event.check)?.name ?? event.check} ${event.success ? 'succeeds' : 'fails'}`, event.success ? 'good' : 'miss')); break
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
          const alarm = isSerious(feature) && ours(event.target)
          // What somebody does themselves, such as charging, is neither.
          const itself = event.source === event.target && !isSerious(feature)
          if (feature.kind === 'condition') add(alarm ? word(event.target, feature.name, 'grave') : itself ? word(event.target, feature.name.toLowerCase(), 'info') : news(event.target, feature.name.toLowerCase(), false))
          if (event.feature === 'feature.prone' || event.feature === 'feature.asleep') add({ type: 'posture', who: event.target, posture: event.feature === 'feature.prone' ? 'prone' : 'lying' })
          else if (feature.tags.includes('out-of-it')) add({ type: 'posture', who: event.target, posture: 'sitting' })
          add(...waveOf(event.target, event.feature))
          break
        }
        case 'removed': if ((event.feature === 'feature.prone' || event.feature === 'feature.asleep' || content.feature(event.feature).tags.includes('out-of-it')) && !gone(event.target) && w.isUp(event.target)) add({ type: 'posture', who: event.target, posture: 'standing' }); break
        case 'immune': add(word(event.target, 'immune', 'miss')); break
        case 'resisted': add(word(event.target, 'resists', ours(event.target) ? 'good' : 'bad')); break
        case 'ability-damage': add(word(event.target, `${event.ability.toUpperCase()} −${event.amount}`, ours(event.target) ? 'harm' : 'dealt')); break
        case 'dropped': falls(event.who, 'lying'); break
        case 'died': falls(event.who, 'dead'); break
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
        case 'cast': effect(event.caster, withEnergy(content, content.action(event.spell), event.energy), event.targets, event.squares); break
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
          if (event.change !== 'done') add(word(event.who, event.change === 'lost' ? `${name}: broken off` : `${name}, ${event.of - event.left + 1} of ${event.of}`, event.change !== 'lost' ? 'info' : ours(event.who) ? 'grave' : 'good'))
          break
        }
        default:
      }
      if (event === end) add(...fates())
    }
    return walks(steps)

    /** A song or a circle that begins shows how far it goes and whom it reaches. */
    function waveOf(who: string, feature: string): Cue[] {
      if (!after.encounter || after.encounter.winner !== null || gone(who)) return []
      const heroes = w.present().filter(ours)
      if (!ours(who) && !heroes.some((id) => sees(w, id, who))) return []
      const aura = auraReach(after, content, who, feature, { seenBy: heroes })
      if (!aura) return []
      const own = space.squaresOf(w, who)
      const rim = aura.squares.length > 0
      const feet = (id: string) => w.distance(who, id)
      const squares = (n: number) => n / space.FEET
      // Without an edge it runs to whoever is farthest away, and no farther than the eye follows.
      const reach = rim ? Math.max(...aura.squares.map((p) => squares(space.distanceOf(space.map(w), own, [p])))) : Math.min(FARTHEST, Math.max(NEAREST, ...aura.reached.map((id) => squares(feet(id)))))
      const floors = rim ? aura.squares : [...space.floorsNear(space.map(w), own, (reach + 1) * space.FEET)]
      return [{ type: 'wave', who, squares: floors.map(space.keyOf), reach, rim, color: ours(who) ? '#ffbf5a' : '#ff6a4a', reached: aura.reached }]
    }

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
    const goesOn = step.length === 1 && result.at(-1)?.length === 1 && now.type === 'move' && before?.type === 'move' && now.who === before.who && !now.push && !before.push && now.rush === before.rush
    if (goesOn) result[result.length - 1] = [{ ...now, through: [...(before.through ?? []), before.to] }]
    else result.push(step)
  }
  return result
}
