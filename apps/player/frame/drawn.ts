// When the game is on the screen, so that the page around it can take its picture away.

export interface Drawing { stage: { readonly frames: number } | null; guard: { readonly ok: boolean }; /** This browser cannot draw at all. */ unable: boolean }
/** `next` calls back with the next picture of the browser. */
export async function whenDrawn(studio: Drawing, next: (then: () => void) => void): Promise<void> {
  // Two: with the first one everything goes to the graphics chip, and that is what takes long.
  do await new Promise<void>((resolve) => next(resolve))
  while (studio.guard.ok && !studio.unable && (studio.stage?.frames ?? 0) < 2)
}
