// The card beside the bar grows with what there is to say. It never leaves the window: first it takes two columns, then the letters get smaller.
import { toUi } from '@fukuro/ui'

/** How small the letters may get, as a share of what the player has chosen. */
const SHARES = [1, 0.92, 0.84, 0.76, 0.68, 0.6]

/** Whether all of it can be seen. */
function fits(card: HTMLElement): boolean {
  const { top, left, right, bottom } = card.getBoundingClientRect()
  // Asked of the parts and not of scrollHeight: the picture of a die is larger than its place.
  // The styles say in this margin what lies at the top of the window, such as the line of the Studio.
  return toUi(top) >= (parseFloat(getComputedStyle(card).scrollMarginTop) || 0) && left >= 0 && right <= innerWidth && [...card.children].every((part) => part.getBoundingClientRect().bottom <= bottom)
}
/** The largest of its shapes that fits. If none does, the smallest. */
export function fitCard(card: HTMLElement): void {
  delete card.dataset['wide']
  card.style.removeProperty('--u')
  if (fits(card)) return
  card.dataset['wide'] = ''
  for (const share of SHARES) {
    if (share < 1) card.style.setProperty('--u', `calc(var(--unit, 16px) * ${share})`)
    if (fits(card)) return
  }
}
