// Time in the running world: ten beats are a second, sixty are a round.
export const BEATS_PER_ROUND = 60
/** Outside of a fight everybody walks at the same pace: 60 feet per round, in squares per beat. */
export const PACE = 12 / BEATS_PER_ROUND
/** So much faster can the party walk if the player likes. Only their feet: the clock, guards and villagers go on as always. */
export const MOST_HASTE = 3
