// Everything that decides something in this game.
import { chargeTheGlove, letTheStormGo } from './storm-glove.ts'
import { dressForWork } from './dress-for-work.ts'
import { showTheGlove } from './gatekeeper.ts'
import { hideInSteam } from './steam-valve.ts'
import { pressure } from './pressure.ts'
import { scald } from './scald.ts'
import { blowOff } from './blow-off.ts'
import { nightShift } from './night-shift.ts'

export const scripts = [chargeTheGlove, letTheStormGo, showTheGlove, dressForWork, hideInSteam, scald, pressure, blowOff, nightShift]
