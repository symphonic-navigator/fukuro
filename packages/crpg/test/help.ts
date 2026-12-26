import { look, space, type Content, type GameState, type Point } from '@fukuro/rules'

export const reachableFor = (state: GameState, content: Content, id: string, feet: number): Point[] => look(state, content, (w) => [...space.reachable(w, id, feet).values()].map((r) => r.at))
export const hasLine = (state: GameState, a: { x: number; y: number }, b: { x: number; y: number }): boolean => space.hasLine(state.encounter!.map, [{ ...a, layer: 0 }], [{ ...b, layer: 0 }])
