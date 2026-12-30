// What lies on the ground, for the stage: `look` of a ground says how it is painted, and a ground without words is a smear.
import { depthOf, knowsTrap, type Content, type GameState } from '@fukuro/rules'
import { HEROES } from '@fukuro/crpg'
import type { GroundView } from '@fukuro/render'

const word = (look: Record<string, unknown>, key: string): string | undefined => (typeof look[key] === 'string' ? look[key] : undefined)
/** What a trap looks like that can hurt nobody any more. */
const SPENT = '#6f6a62'
/** `views`: everything that is painted. `zones`: squares of clouds and the like, which only have a color of the interface. `thing`: where a chest or door lies that a trap can guard. */
export function groundsOf({ zones, instances, secrets }: Pick<GameState, 'zones' | 'instances' | 'secrets'>, content: Content, thing: (key: string) => readonly string[] = () => []): { views: GroundView[]; zones: string[] } {
  const views: (GroundView & { air: boolean })[] = []
  const rest: string[] = []
  for (const zone of Object.values(zones)) {
    const feature = instances[`${zone.id}/effect`]?.feature
    if (zone.trap) {
      // Nobody sees what the party has not found.
      if (!feature || !content.has(feature) || !knowsTrap({ secrets }, zone, HEROES)) continue
      const look = (content.trap(feature).look ?? {}) as Record<string, unknown>
      const squares = zone.squares.length > 0 ? zone.squares : zone.trap.is === 'armed' ? thing(zone.trap.guards ?? '') : []
      const color = zone.trap.is === 'armed' ? word(look, 'color') : SPENT
      if (squares.length > 0) views.push({ look: word(look, 'like') ?? 'trap', ...(color ? { color } : {}), squares, air: false })
      continue
    }
    if (!feature?.startsWith('ground.') || !content.has(feature)) { rest.push(...zone.squares); continue }
    const ground = content.ground(feature)
    const look = (ground.look ?? {}) as Record<string, unknown>
    const [sign, steps] = [word(look, 'sign'), word(look, 'steps')]
    views.push({ look: word(look, 'like') ?? 'film', color: word(look, 'color'), ...(steps ? { steps } : {}), ...(sign ? { sign: { look: sign, color: word(look, 'signColor') } } : {}), ...(ground.deep ? { feet: depthOf({ instance: instances[`${zone.id}/effect`]! }) } : {}), squares: zone.squares, air: ground.in === 'air' })
  }
  return { views: views.sort((a, b) => Number(a.air) - Number(b.air)).map(({ air: _, ...view }) => view), zones: rest }
}
