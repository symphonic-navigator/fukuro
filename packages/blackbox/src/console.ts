// What a page tells the console, for somebody who cannot look into it: a phone has none. Graphics chips say there, and only there, what they could not do.

/** Letters of one message, how often the same one counts, and how many different ones. */
const [LONG, SAME, MANY] = [900, 3, 60]
type Voice = 'warn' | 'error'
const word = (it: unknown): string => {
  if (it instanceof Error) return it.message
  if (typeof it !== 'object' || it === null) return String(it)
  try { return JSON.stringify(it) ?? String(it) } catch { return String(it) }
}
/** Hears warnings and errors, and they still reach the console. Gives back how to stop. */
export function hearConsole(heard: (voice: Voice, text: string) => void, from: Pick<Console, Voice> = console): () => void {
  const times = new Map<string, number>()
  const before = { warn: from.warn, error: from.error }
  let busy = false
  const listening = (voice: Voice) => function (this: unknown, ...words: unknown[]): void {
    before[voice].apply(from, words)
    // Whoever writes it down may have something to say as well.
    if (busy) return
    busy = true
    try {
      const all = words.map(word).join(' ')
      const text = all.length > LONG ? `${all.slice(0, LONG)} …` : all
      const time = (times.get(text) ?? 0) + 1
      if (time > SAME || (time === 1 && times.size >= MANY)) return
      times.set(text, time)
      heard(voice, text)
    } finally { busy = false }
  }
  const mine = { warn: listening('warn'), error: listening('error') }
  Object.assign(from, mine)
  return () => { for (const voice of ['warn', 'error'] as const) if (from[voice] === mine[voice]) from[voice] = before[voice] }
}
