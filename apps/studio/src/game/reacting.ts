// Reactions in words: what one costs, and what it is set to. For the window in the fight and for the page.
import type { Content, Reaction, ReactionMode, ReactionOffer } from '@fukuro/rules'

/** In the order they stand beside each other. */
export const MODES: readonly { id: ReactionMode; name: string }[] = [{ id: 'never', name: 'Never' }, { id: 'ask', name: 'Ask' }, { id: 'always', name: 'Always' }]
export const nameOfMode = (mode: ReactionMode): string => MODES.find((it) => it.id === mode)!.name
/** The next one, and from the last to the first. */
export const nextMode = (mode: ReactionMode, by: 1 | -1 = 1): ReactionMode => { const at = MODES.findIndex((it) => it.id === mode); return MODES[(at + by + MODES.length) % MODES.length]!.id }

const list = (words: (string | null | undefined | false)[]): string => words.filter(Boolean).join(', and ')
const large = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1)
const OF_OFFER: Record<Reaction['cost'], string> = { free: '', immediate: 'the next swift action', opportunity: 'one attack of opportunity', readied: '' }
/** What this one takes right now. */
export const costOfOffer = ({ price, cost, left }: Pick<ReactionOffer, 'price' | 'cost' | 'left'>): string => list([price, left !== null && `one of ${left} left`, OF_OFFER[cost]]) || (cost === 'readied' ? 'nothing more, it was paid for already' : 'nothing')
const OF_REACTION: Record<Reaction['cost'], string> = { free: '', immediate: 'the next swift action', opportunity: 'one of the attacks of opportunity of a round', readied: 'a readied action, chosen in your own turn' }
/** What it takes at all. */
export function costOfReaction({ price, cost, uses }: Reaction, content: Content): string {
  const from = uses === undefined ? undefined : content.ofKind('feature').find((it) => it.resources?.[uses])
  return large(list([price, uses !== undefined && `one use${from ? ` of ${from.name}` : ''}`, OF_REACTION[cost]]) || 'nothing')
}
