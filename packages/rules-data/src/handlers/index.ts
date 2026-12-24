import type { AnyHandler } from '@fukuro/rules'
import { ACTIONS } from './actions.ts'
import { GENERAL } from './general.ts'

export const HANDLERS: AnyHandler[] = [...GENERAL, ...ACTIONS]
