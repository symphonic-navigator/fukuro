// A phone has no room to give away: the first tap asks for the whole screen, and for the wide side of it. Where that is not allowed nothing happens.

/** The short side of a phone, in CSS pixels. Tablets are larger. */
const PHONE = 500
export const isPhone = (finger: boolean, { width, height }: { width: number; height: number }): boolean => finger && Math.min(width, height) < PHONE

/** Once: whoever leaves the whole screen does not get it again by itself. It is in the menu. */
export function phoneTakesWholeScreen(): void {
  if (!document.fullscreenEnabled || !isPhone(matchMedia('(pointer: coarse)').matches, screen)) return
  addEventListener('click', () => {
    if (document.fullscreenElement) return
    const turn = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }
    void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => turn.lock?.('landscape')).catch(() => {})
  }, { capture: true, once: true })
}
