export interface Box { left: number; top: number; right: number; bottom: number }
const GAP = 8

/** Moves a text out from under a box of the interface: down or to the side, whichever is less. Where nothing is hidden, it stays. */
export function clearOf(text: Box, box: Box | null, wide: number): { x: number; y: number } {
  if (!box || text.right <= box.left || text.left >= box.right || text.bottom <= box.top || text.top >= box.bottom) return { x: 0, y: 0 }
  const down = box.bottom + GAP - text.top
  const aside = box.right + GAP - text.left
  return aside < down && text.right + aside <= wide - GAP ? { x: aside, y: 0 } : { x: 0, y: down }
}
