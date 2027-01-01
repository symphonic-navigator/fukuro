// The base assets, all built by code.
import type { Asset } from '@fukuro/render'
import { FLOORS, WALLS } from './architecture.ts'
import { CAVE } from './cave/scape.ts'
import { ELEMENTS } from './elements.ts'
import { FIGURES } from './figures.ts'
import { PROPS } from './props.ts'
import { DECKS, STAIRS, THINGS } from './storeys.ts'
import { TAVERN } from './tavern/scape.ts'

export const BASE_ASSETS: Asset[] = [CAVE, TAVERN, ...WALLS, ...FLOORS, ...PROPS, ...DECKS, ...STAIRS, ...THINGS, ...FIGURES, ...ELEMENTS]
export { ELEMENT_COLORS } from './elements.ts'
export type { ElementalLook, LightLook } from './elements.ts'
export type { BeastLook, HumanoidLook, SpiderLook } from './figures.ts'
export { SHIELDS, type ShieldShape, TWO_HANDED, WEAPONS, type WeaponShape } from './gear.ts'
export { heldShield, heldWeapon } from './figures.ts'
export { figureFromFile, posedAs, serpentFromFile, type FigureFromFile, type SerpentFromFile } from './from-file.ts'
export { fitted, propFromFile, thingSkin, type FileOfProp, type PropFromFile } from './prop-from-file.ts'
export { entryOf, measureGlb, type Measured } from './measure.ts'
