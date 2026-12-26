// The service worker: the game works without a network, and a new version waits for the next start.
export class Updates {
  waiting = false
  /** Everything has been stored, so no network is needed any more. */
  offline = false
  #changed: () => void
  #registration: ServiceWorkerRegistration | null = null
  #going = false
  constructor(changed: () => void) { this.#changed = changed }

  begin(): void {
    const { serviceWorker } = navigator
    if (!serviceWorker || !isSecureContext) return
    serviceWorker.addEventListener('message', ({ data }) => { if (data === 'filled') { this.offline = true; this.#changed() } })
    serviceWorker.addEventListener('controllerchange', () => { if (this.#going) location.reload() })
    void serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(async (registration) => {
      this.#registration = registration
      const look = () => { if (registration.waiting && registration.active) { this.waiting = true; this.#changed() } }
      look()
      registration.addEventListener('updatefound', () => registration.installing?.addEventListener('statechange', look))
      // Registering a worker that is known already looks for nothing new, and a game on the home screen may stay open for days.
      const ask = () => void registration.update().catch(() => {})
      if (registration.active) ask()
      setInterval(ask, 3_600_000)
      const ready = await serviceWorker.ready
      ready.active?.postMessage('fill')
    }).catch((error: unknown) => console.warn('Not available offline:', error))
  }
  /** Changes over to the new version. The page loads anew. */
  go(): void {
    this.#going = true
    const { waiting } = this.#registration ?? {}
    if (waiting) waiting.postMessage('go')
    else location.reload()
  }
}
