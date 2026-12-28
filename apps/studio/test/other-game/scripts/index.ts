// Everything that decides something in this game.
import { chargeTheGlove, letTheStormGo } from './storm-glove.ts'
import { showTheGlove } from './gatekeeper.ts'
import { hideInSteam } from './steam-valve.ts'

export const scripts = [chargeTheGlove, letTheStormGo, showTheGlove, hideInSteam]
