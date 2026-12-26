// The line from the game to the shell around it.
import type { Ask, News, Reply, Start } from '../wire.ts'

export class Link {
  #port: MessagePort
  #next = 0
  #waiting = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>()
  #listeners = new Set<(news: News) => void>()
  constructor(port: MessagePort) {
    this.#port = port
    port.onmessage = ({ data }: MessageEvent<Reply | News>) => {
      if ('news' in data) return this.#listeners.forEach((listener) => listener(data))
      const waiting = this.#waiting.get(data.id)
      this.#waiting.delete(data.id)
      if (data.ok) waiting?.resolve(data.value)
      else waiting?.reject(new Error(data.problem))
    }
  }
  ask<T = unknown>(ask: Ask): Promise<T> {
    return new Promise((resolve, reject) => {
      const id = this.#next++
      this.#waiting.set(id, { resolve, reject })
      this.#port.postMessage({ id, ask })
    })
  }
  /** For what needs no answer. A refusal only goes to the console. */
  tell(ask: Ask): void { this.ask(ask).catch((error: Error) => console.warn(error.message)) }
  listen(listener: (news: News) => void): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
}
export const begun = (globalThis as unknown as { fukuroStart: { start: Start; port: MessagePort; dog: MessagePort } }).fukuroStart
