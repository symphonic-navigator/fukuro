// What "code" and "scripts" of a game have in common: scripts for fights and lines may stand in either.
import type { OpenCode } from '@fukuro/game'
import type { OpenScripts } from '@fukuro/game/scripts'

/** The code of a game with its scripts. What stands in "code" counts at the same name. */
export const withScripts = (code: OpenCode, { fights, lines }: Pick<OpenScripts, 'fights' | 'lines'>): OpenCode => {
  const more = <T extends { name: string }>(own: readonly T[], others: readonly T[]) => [...own, ...others.filter((it) => !own.some((o) => o.name === it.name))]
  return { ...code, fights: more(code.fights, fights), lines: more(code.lines, lines) }
}
