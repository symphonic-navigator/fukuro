import type { AnyHandler } from '@fukuro/rules'
import { ACTIONS } from './actions.ts'
import { CONTROL } from './control.ts'
import { DIVINE } from './divine.ts'
import { CREATURES } from './creatures.ts'
import { GENERAL } from './general.ts'
import { TRAPS } from './traps.ts'
import { GROUND } from './ground.ts'
import { REACTIONS } from './reactions.ts'
import { SONGS } from './songs.ts'
import { SPELLS } from './spells.ts'

export const HANDLERS: AnyHandler[] = [...GENERAL, ...ACTIONS, ...SPELLS, ...DIVINE, ...SONGS, ...CREATURES, ...CONTROL, ...REACTIONS, ...GROUND, ...TRAPS]
