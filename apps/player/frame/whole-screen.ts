// A phone has no room to give away: the first tap asks for the whole screen, and for the wide side of it. Where that is not allowed nothing happens.
import { onPhone } from '../phone.ts'

/** Once: whoever leaves the whole screen does not get it again by itself. It is in the menu. */
export function phoneTakesWholeScreen(): void {
  if (!document.fullscreenEnabled || !onPhone()) return
  addEventListener('click', () => {
    if (document.fullscreenElement) return
    const turn = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }
    void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => turn.lock?.('landscape')).catch(() => {})
  }, { capture: true, once: true })
}
