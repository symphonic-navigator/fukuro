// Everything that decides something in this game.
import { chargeTheGlove, letTheStormGo } from './storm-glove.ts'
import { showTheGlove } from './gatekeeper.ts'
import { hideInSteam } from './steam-valve.ts'
import { pressure } from './pressure.ts'
import { scald } from './scald.ts'
import { blowOff } from './blow-off.ts'

export const scripts = [chargeTheGlove, letTheStormGo, showTheGlove, hideInSteam, scald, pressure, blowOff]
