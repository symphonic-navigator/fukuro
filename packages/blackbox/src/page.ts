// The browser's side: its store, its errors, and when the page comes and goes.
import type { Recorder, Store } from './recorder.ts'

export const pageStore: Store = {
  get: (key) => localStorage.getItem(key), set: (key, text) => localStorage.setItem(key, text), drop: (key) => localStorage.removeItem(key),
  keys: () => Object.keys(localStorage),
}
/** The pages that are open right now each hold a lock with their name. Without locks every other page counts as gone. */
async function openPages(id: string): Promise<string[]> {
  const prefix = 'fukuro.page.'
  try {
    const { held = [] } = await navigator.locks.query()
    await new Promise<void>((resolve) => void navigator.locks.request(prefix + id, () => { resolve(); return new Promise(() => {}) }).catch(() => resolve()))
    return held.flatMap(({ name }) => (name?.startsWith(prefix) ? [name.slice(prefix.length)] : []))
  } catch {
    return []
  }
}
/** Notes errors nobody caught, and begins to watch this page. */
export async function watchPage(recorder: Recorder, id: string): Promise<void> {
  // Without an error object there is nothing to learn: a harmless word from the browser, or a script from elsewhere.
  addEventListener('error', (event) => { if (event.error) recorder.error(event.error) })
  addEventListener('unhandledrejection', (event) => { if (event.reason instanceof Error && event.reason.name !== 'AbortError') recorder.error(event.reason, 'promise') })
  const open = await openPages(id)
  recorder.begin(open)
  const seen = () => (document.hidden ? recorder.leave('away') : recorder.back())
  if (document.hidden) recorder.leave('away')
  document.addEventListener('visibilitychange', seen)
  addEventListener('pagehide', () => recorder.leave('closed'))
  addEventListener('pageshow', (event) => { if (event.persisted) seen() })
}
