// Sneaking in words: what it is worth in a place, and how the dice stand against each enemy.
import type { Spot, Standing } from '@fukuro/crpg'

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
const seconds = (left: number): string => (left <= 0 ? 'New dice at any moment' : `New dice in ${left} s`)

/** `tone`: nobody can notice, the dice are good enough, they have yet to fall, or they will not help. */
export interface SpotWords { tone: 'free' | 'safe' | 'risky' | 'lost'; title: string; line: string }
/** `there`: where the player points, and not where the hero stands. */
export function spotWords(spot: Spot, there: boolean, nameOf: (id: string) => string): SpotWords {
  const where = there ? 'there' : 'here'
  const { is, chance, by, known, how, who, of, stealth, perception } = spot
  const them = by === null ? 'Nobody' : known ? nameOf(by) : 'Somebody out of sight'
  if (is === 'free') return { tone: 'free', title: `Nobody notices you ${where}`, line: 'Out of sight and out of earshot' }
  if (is === 'seen') return { tone: 'lost', title: `In full view ${where}`, line: `${them} sees this place clearly. No roll helps, only being quick` }
  const against = known ? them : them.toLowerCase()
  const why = how === 'ears' ? `${them} cannot see you ${where}, but may hear you` : `${how === 'light' ? 'Dim light' : 'Cover'} ${is === 'lost' ? 'is not enough' : 'helps'} against ${against}`
  const ours = stealth === null ? `${nameOf(who)} has yet to roll Stealth` : `${nameOf(who)}'s Stealth ${stealth}`
  const theirs = perception === null ? 'they have yet to roll Perception' : stealth === null ? `has to beat ${perception}` : `${stealth > perception ? 'beats' : 'does not beat'} ${perception}`
  const dice = stealth === null && perception === null ? of > 1 ? `Nobody has rolled yet. ${nameOf(who)} is the easiest to notice of you ${of}` : 'Nobody has rolled yet' : stealth === null ? `${ours}, and ${theirs}` : perception === null ? `${ours}, ${theirs}` : `${ours} ${theirs}`
  return {
    tone: is === 'safe' ? 'safe' : is === 'lost' ? 'lost' : 'risky',
    title: is === 'safe' ? `Unnoticed ${where}` : is === 'lost' ? `Noticed ${where}` : `${chance}% to stay unnoticed ${where}`,
    line: `${why}. ${dice}`,
  }
}

export interface StandingWords { tone: 'safe' | 'lost' | 'idle'; text: string; note: string }
/** What stands over the head of an enemy while somebody sneaks. */
export function standingWords({ who, view, why, dice }: Standing, nameOf: (id: string) => string): StandingWords {
  if (view === 'plain') return { tone: 'lost', text: 'Sees you', note: `${nameOf(who)} is in full view. No roll helps` }
  const reason = view === 'none' ? why === 'back' ? 'Looks away' : 'Does not see you' : why === 'light' ? 'Dim light' : 'Cover'
  if (!dice) return { tone: 'idle', text: reason, note: 'Nobody has rolled yet' }
  const good = dice.stealth > dice.perception
  return { tone: good ? 'safe' : 'lost', text: `${dice.stealth} ${good ? 'beats' : 'against'} ${dice.perception}`, note: `${reason}. ${capital(nameOf(who))}'s Stealth ${dice.stealth} against Perception ${dice.perception}. ${seconds(dice.left)}` }
}
