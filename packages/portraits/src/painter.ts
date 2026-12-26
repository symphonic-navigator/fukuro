// A painter: a service that turns words into a picture. It says what to send and how to read the reply. Whoever holds the key does the sending.

export interface Model {
  id: string
  name: string
  /** Dollars for one picture, and for one that is painted after another picture. Null: it can't do that. */
  price: number
  priceAfter: number | null
  /** About how long it takes. */
  seconds: number
  note?: string
}
export interface Order {
  model: string
  words: string
  /** A picture whose face has to stay the same, as data: address. */
  after?: string
}
export interface Request { path: string; body: unknown }
/** The picture itself, or an address where it lies. */
export interface Painted { picture: string; cost: number | null }
export interface Painter {
  id: string
  name: string
  /** Where requests go. The key is sent nowhere else. */
  host: string
  /** Name of the environment variable that can hold the key. */
  variable: string
  /** Where a player gets a key. */
  site: string
  /** What the player has to know before the first order. */
  privacy: string
  models: Model[]
  request(order: Order): Request
  /** Reads a good reply. Throws an Error with a sentence for the player if there is no picture in it. */
  read(reply: unknown): Painted
  /** Turns a bad reply into a sentence for the player. */
  problem(status: number, reply: unknown): string
  /** Asks for something that costs nothing, to see whether a key works. */
  check: Request
  /** Dollars that are left, from the reply to `check`. */
  credit(reply: unknown): number | null
  /** Signing in with OAuth and PKCE, where the service has it. */
  signIn?: { authorize(options: { callback: string; challenge: string; state: string }): string; exchange(options: { code: string; verifier: string }): Request; key(reply: unknown): string }
}
export const modelOf = (painter: Painter, id: string): Model | undefined => painter.models.find((m) => m.id === id)
