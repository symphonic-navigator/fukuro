import type { AnyHandler } from '@fukuro/rules'
import { ACTIONS } from './actions.ts'
import { CREATURES } from './creatures.ts'
import { GENERAL } from './general.ts'
import { SPELLS } from './spells.ts'

export const HANDLERS: AnyHandler[] = [...GENERAL, ...ACTIONS, ...SPELLS, ...CREATURES]
