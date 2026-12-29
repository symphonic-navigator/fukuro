// Runs in the page before anything else: a controller made of numbers, and a clock that only goes when somebody moves. So a slow machine without a
// graphics chip plays exactly as a fast one does.
export const CLOCK = `(() => {
  const [realNow, realFrame, realLater, realStop] = [performance.now.bind(performance), requestAnimationFrame.bind(globalThis), setTimeout.bind(globalThis), clearTimeout.bind(globalThis)]
  let [stopped, now, count] = [false, 0, 0]
  let frames = new Map()
  const timers = new Map()
  performance.now = () => (stopped ? now : realNow())
  globalThis.requestAnimationFrame = (run) => { frames.set(++count, run); if (!stopped) realFrame(flush); return count }
  globalThis.cancelAnimationFrame = (id) => { frames.delete(id) }
  globalThis.setTimeout = (run, ms = 0, ...rest) => {
    if (typeof run !== 'function') return realLater(run, ms)
    const id = 1e9 + ++count
    timers.set(id, { at: performance.now() + (ms || 0), run: () => run(...rest), real: stopped ? null : realLater(() => { if (timers.delete(id)) run(...rest) }, ms) })
    return id
  }
  globalThis.clearTimeout = (id) => { const it = timers.get(id); if (it) (realStop(it.real), timers.delete(id)); else realStop(id) }
  const flush = () => { const due = frames; frames = new Map(); for (const run of due.values()) { try { run(performance.now()) } catch (error) { reportError(error) } } }
  const pad = { id: 'Hands (STANDARD GAMEPAD)', index: 1, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }
  // The dongle of a keyboard often sits in the first slot.
  const dongle = { ...pad, id: 'Dongle', index: 0, mapping: '', buttons: [], axes: [] }
  navigator.getGamepads = () => [dongle, pad, null, null]
  // Nothing is drawn, which is much faster. Where things stand is reckoned, not read from the picture.
  if (!globalThis.__drawing) for (const kind of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'blitFramebuffer']) { const old = WebGL2RenderingContext.prototype[kind]; WebGL2RenderingContext.prototype[kind] = function (...a) { if (globalThis.__drawing) return old.apply(this, a) } }
  // React and promises go on between two pictures.
  const channel = new MessageChannel()
  let waiting = []
  channel.port1.onmessage = () => { const all = waiting; waiting = []; for (const go of all) go() }
  const breathe = () => new Promise((done) => { waiting.push(done); channel.port2.postMessage(0) })
  globalThis.__hands = {
    stop() {
      if (stopped) return
      now = realNow()
      stopped = true
      for (const it of timers.values()) { realStop(it.real); it.real = null }
    },
    go() { stopped = false; for (const [id, it] of timers) it.real = realLater(() => { if (timers.delete(id)) it.run() }, Math.max(0, it.at - realNow())); realFrame(flush) },
    /** One moment after the other, sixty in a second. */
    async play(moments) {
      for (const { axes, buttons } of moments) {
        now += 1000 / 60
        pad.axes = axes
        pad.timestamp = now
        pad.buttons = pad.buttons.map((_, i) => ({ value: buttons[i] ?? 0, pressed: (buttons[i] ?? 0) > 0.1, touched: false }))
        for (const [id, it] of [...timers]) if (it.at <= now && timers.delete(id)) it.run()
        flush()
        await breathe()
        await breathe()
      }
    },
  }
})()`
