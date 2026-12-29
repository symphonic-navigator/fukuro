// What lies on the ground, for the stage: `look` of a ground says how it is painted, and a ground without words is a smear.
import type { Content, GameState } from '@fukuro/rules'
import type { GroundView } from '@fukuro/render'

const PLAIN = '#6a6256'
const word = (look: Record<string, unknown>, key: string): string | undefined => (typeof look[key] === 'string' ? look[key] : undefined)
/** `views`: everything that is painted. `zones`: squares of clouds and the like, which only have a color of the interface. */
export function groundsOf({ zones, instances }: Pick<GameState, 'zones' | 'instances'>, content: Content): { views: GroundView[]; zones: string[] } {
  const views: (GroundView & { air: boolean })[] = []
  const rest: string[] = []
  for (const zone of Object.values(zones)) {
    const feature = instances[`${zone.id}/effect`]?.feature
    if (!feature?.startsWith('ground.') || !content.has(feature)) { rest.push(...zone.squares); continue }
    const ground = content.ground(feature)
    const look = (ground.look ?? {}) as Record<string, unknown>
    const sign = word(look, 'sign')
    views.push({ look: word(look, 'like') ?? 'film', color: word(look, 'color') ?? PLAIN, ...(sign ? { sign: { look: sign, color: word(look, 'signColor') ?? PLAIN } } : {}), squares: zone.squares, air: ground.in === 'air' })
  }
  return { views: views.sort((a, b) => Number(a.air) - Number(b.air)).map(({ air: _, ...view }) => view), zones: rest }
}
