import type { AnyHandler } from '@fukuro/rules'
import { ACTIONS } from './actions.ts'
import { CONTROL } from './control.ts'
import { DIVINE } from './divine.ts'
import { CREATURES } from './creatures.ts'
import { GENERAL } from './general.ts'
import { TRAPS } from './traps.ts'
import { GROUND } from './ground.ts'
import { REACTIONS } from './reactions.ts'
import { SPELLS } from './spells.ts'

export const HANDLERS: AnyHandler[] = [...GENERAL, ...ACTIONS, ...SPELLS, ...DIVINE, ...CREATURES, ...CONTROL, ...REACTIONS, ...GROUND, ...TRAPS]
