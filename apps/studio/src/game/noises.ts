// Which sounds belong to a step, a blow, a spell or a fall. Only names, best one first: whoever plays them takes the first that somebody has recorded.
import { naturalAttack, weaponKind, type Action, type Content, type GameEvent, type World } from '@fukuro/rules'
import { BURNING, type CueSound, type Step } from '@fukuro/render'

type Attack = Extract<GameEvent, { type: 'attack' }>
const word = (look: object | undefined, key: string): string | undefined => { const it = (look as Record<string, unknown> | undefined)?.[key]; return typeof it === 'string' ? it : undefined }
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** What armor or a shield sounds like: its word, or what such things usually are made of. */
const MADE_OF = { light: 'leather', medium: 'mail', heavy: 'plate', shield: 'wood' } as const
export function madeOf(base: string, content: Content): string | null {
  const { armor, look } = content.item(base)
  return armor ? word(look, 'sounds') ?? MADE_OF[armor.kind] : null
}
/** What somebody wears, or the shield they carry. */
function worn(w: World, who: string, shield: boolean): string | null {
  if (!w.state.creatures[who]) return null
  for (const { base, where } of w.worn(who)) if (where.at === 'worn' && (w.content.item(base).armor?.kind === 'shield') === shield) { const made = madeOf(base, w.content); if (made) return made }
  return null
}

const SHIELD = new Set(['shield', 'shield-enhancement'])
const ARMOR = new Set(['armor', 'armor-enhancement'])
const HIDE = new Set(['natural-armor', 'natural-armor-enhancement'])
/** What a blow that missed by a little has struck: first the shield, then the armor, then the hide. Null: nothing, it went past. */
function stoppedBy(w: World, { target, total, ac, acParts }: Pick<Attack, 'target' | 'total' | 'ac' | 'acParts'>): string | null {
  let missing = ac - total
  if (missing <= 0) return null
  const within = (types: ReadonlySet<string>) => { missing -= acParts.reduce((sum, it) => sum + (it.counts && types.has(it.type) ? it.value : 0), 0); return missing <= 0 }
  if (within(SHIELD)) return worn(w, target, true) ?? 'wood'
  if (within(ARMOR)) return worn(w, target, false) ?? 'leather'
  return within(HIDE) ? 'hide' : null
}

/** When in the movement the weapon comes, and when it lands. */
const [SWING, LANDS, LEAVES] = [0.22, 0.5, 0.5]
/** `strike`: with the movement of the attacker. `flight`: with what flies, if anything does. */
export function blowSounds(w: World, event: Attack): { strike: CueSound[]; flight: CueSound[] } {
  const { content, state } = w
  const item = state.items[event.weapon]
  const natural = event.weapon.startsWith('natural:') && state.creatures[event.attacker] ? naturalAttack(w, event.attacker, event.weapon) : undefined
  const kind = item ? content.item(item.base) : undefined
  // The ray of a spell sounds with the spell.
  if (!item && content.has(event.weapon) && event.weapon.startsWith('action.')) return { strike: [], flight: [] }
  const own = word(kind?.look, 'sounds') ?? (natural && slug(natural.name))
  const names = [...(own ? [`hit-${own}`] : []), ...(kind?.weapon?.types ?? natural?.types ?? ['bludgeoning']).map((type) => `hit-${type}`), 'hit']
  const [strike, landing]: [CueSound[], CueSound[]] = [[], []]
  const at = event.ranged ? 1 : LANDS
  if (event.ranged && !kind?.weapon?.melee) strike.push({ at: LEAVES, names: [...(own ? [`shoot-${own}`] : []), /crossbow/.test(item ? weaponKind(content, item.base) : '') ? 'shoot-crossbow' : 'shoot-bow', 'shoot'] })
  else strike.push({ at: SWING, names: [kind?.weapon?.hands === 'two' ? 'swing-heavy' : 'swing-light', 'swing'] })
  if (event.outcome === 'hit' || event.outcome === 'critical') landing.push({ at, names })
  if (event.outcome === 'critical') landing.push({ at, names: ['hit-critical'] })
  if (event.outcome === 'miss') { const met = stoppedBy(w, event); if (met) landing.push({ at, names: [`block-${met}`, 'block'] }) }
  return event.ranged ? { strike, flight: landing } : { strike: [...strike, ...landing], flight: [] }
}

export const castSounds = ({ spell }: Action): CueSound[] => (spell ? [{ at: 0, names: [`cast-${spell.school}`, 'cast'] }] : [])
/** What happens where it lands. */
export function magicSounds(action: Action, at: number): CueSound[] {
  const words = [...action.damage.map((it) => it.type), ...(action.spell?.descriptors ?? []), ...(action.heal ? ['healing'] : []), ...(action.spell ? [action.spell.school] : [])]
  return words.length > 0 ? [{ at, names: [...new Set(words)].map((it) => `magic-${it}`).concat(action.spell ? ['magic'] : []) }] : []
}
export const fallSounds = (w: World, who: string): CueSound[] => { const made = worn(w, who, false); return [{ at: 0.7, names: [...(made ? [`fall-${made}`] : []), 'fall'] }] }

/** Somebody ends in lava: with the leap, when all is black, and when they fall apart. */
export const burntSounds = (): CueSound[] => [{ at: BURNING.leaps / BURNING.over, names: ['burnt-leap', 'magic-fire'] }, { at: BURNING.black / BURNING.over, names: ['burnt-poof'] }, { at: BURNING.falls / BURNING.over, names: ['burnt-heap', 'fall'] }]

export interface Noise { names: string[]; loud: number }
const GAIT = { walk: 0.5, run: 0.7, sneak: 0.12 } as const
/** Whom the player does not lead stays in the background. */
const OTHERS = 0.5
/** One foot of a figure: `look.steps` says what kind of feet it has, `look.gear` what clinks on it. */
export function stepSounds({ who: { look }, gait, surface, leads, near }: Pick<Step, 'gait' | 'surface' | 'leads' | 'near'> & { who: Pick<Step['who'], 'look'> }): Noise[] {
  const [feet, gear] = [word(look, 'steps'), word(look, 'gear')]
  if (feet === 'none' || surface === 'none') return []
  const loud = near * GAIT[gait] * (leads ? 1 : OTHERS)
  const ground = surface ? [`step-${surface}`] : []
  const names = feet ? [...ground.map((it) => `${it}-${feet}`), `step-${feet}`, ...ground, 'step'] : [...ground, 'step']
  return [{ names, loud }, ...(gear ? [{ names: [`gear-${gear}`], loud: loud * 0.6 }] : [])]
}
/** Sounds that have to be there the moment they are wanted. */
export const isQuick = (name: string): boolean => /^(step|gear|swing|hit|block|shoot|cast|magic|fall|break|smash|trap|ground|burnt)(-|$)/.test(name)
/** A whole party would sound like a drum roll: whoever comes too soon after another is left out, except the one the player leads. */
export class Marching {
  #last = -Infinity
  lets(leads: boolean, now: number): boolean {
    if (!leads && now - this.#last < 0.045) return false
    this.#last = now
    return true
  }
}
