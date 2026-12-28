// A scene as the stage wants it: doors, hatches and ladders become things with a place, a size and a direction.
import { landOfScene, type Scene } from '@fukuro/crpg'
import type { Content, MoodDef } from '@fukuro/rules'
import type { ObjectView, SceneView, StairsView } from '@fukuro/render'

const turnOf = (from: readonly [number, number], to: readonly [number, number]): number => (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI

/** The light of a scene by its name. A name nobody knows is found by the check; until then there is some light. */
export function moodOf(name: string, content: Content): MoodDef {
  const mood = content.mood(name) ?? content.ofKind('mood')[0]
  if (!mood) throw new Error('The game has no light at all. It needs a definition such as "mood.day".')
  return mood
}
export function sceneView(scene: Scene, content: Content): SceneView {
  const { floor, mood, size, walls, props, difficult, floors, stairs, objects, links, rotation } = scene
  const land = landOfScene(scene)
  const things = objects.map((o): ObjectView => {
    const common = { key: o.key, asset: o.asset, height: o.height ?? 0, state: o.state }
    if (o.kind === 'door') return { ...common, at: [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2], size: [Math.hypot(o.to[0] - o.from[0], o.to[1] - o.from[1]), o.thickness], turn: turnOf(o.from, o.to) }
    return { ...common, at: o.at, size: o.kind === 'trapdoor' ? o.size : [1, 1], turn: o.turn }
  })
  const ladders = links.filter((l) => l.kind === 'ladder' || l.kind === 'rope').map((l): StairsView => {
    const [low, high] = l.from[2] <= l.to[2] ? [l.from, l.to] : [l.to, l.from]
    const long = Math.max(0.01, Math.hypot(high[0] - low[0], high[1] - low[1]))
    const [dx, dy] = [(high[0] - low[0]) / long, (high[1] - low[1]) / long]
    // It leans against the edge one climbs over.
    const at = Math.min(0.45, long / 2)
    return { asset: l.kind === 'rope' ? 'stairs.rope' : 'stairs.ladder', from: [low[0] + dx * at, low[1] + dy * at], to: [low[0] + dx * (at + 0.07), low[1] + dy * (at + 0.07)], width: 0.5, bottom: low[2], top: high[2] }
  })
  return { ...(rotation === undefined ? {} : { rotation }), floor, ...(land ? { land } : {}), mood: moodOf(mood, content), size, walls, props, difficult, floors: floors.map(({ key: _, ...rest }) => rest), stairs: [...stairs, ...ladders], objects: things }
}
