// The base assets, all built by code.
import type { Asset } from '@fukuro/render'
import { FLOORS, WALLS } from './architecture.ts'
import { FIGURES } from './figures.ts'
import { PROPS } from './props.ts'

export const BASE_ASSETS: Asset[] = [...WALLS, ...FLOORS, ...PROPS, ...FIGURES]
export type { BeastLook, HumanoidLook, SpiderLook } from './figures.ts'
export { WEAPONS, type WeaponShape } from './gear.ts'
