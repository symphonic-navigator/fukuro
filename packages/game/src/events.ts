// What has happened between two moments of a game. Every host has the same events this way.
import type { GameView, ShowEvents } from './contract.ts'

export type Happened = { [Name in keyof ShowEvents]: [Name, ShowEvents[Name]] }[keyof ShowEvents]
export function between(before: GameView | null, game: GameView): Happened[] {
  const happened: Happened[] = []
  // Whoever begins in the middle of a fight hears of it too.
  if (game.mode === 'fight' && before?.mode !== 'fight') happened.push(['fight', { game }])
  if (game.round !== null && game.round !== (before?.round ?? null)) happened.push(['round', { round: game.round }])
  if (before && game.turn !== before.turn) happened.push(['turn', { who: game.people.find((p) => p.id === game.turn) ?? null }])
  for (const who of before ? game.people : []) {
    const was = before!.people.find((p) => p.id === who.id)
    if (!was) continue
    if (was.health !== who.health) happened.push(['health', { who, before: was.health }])
    if (was.up && !who.up) happened.push(['down', { who }])
  }
  if (before?.mode === 'fight' && game.mode !== 'fight') happened.push(['peace', { game }])
  happened.push(['change', { game, before }])
  return happened
}
