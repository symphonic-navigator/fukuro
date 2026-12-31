/** @jsxImportSource @fukuro/game */
// What has just happened: small messages at the side, and plain words above the action bar. They glide up, and burst once they have been read.
import { definePart, type Notice } from '@fukuro/game'
import { ItemPicture } from '@fukuro/game/ui'
import type { CSSProperties } from '@fukuro/game/react'

const [COLUMNS, ROWS] = [7, 2]
/** The same pieces every time: where each is cut out, and where it flies. */
const SHARDS = Array.from({ length: COLUMNS * ROWS }, (_, i): CSSProperties => {
  const [x, y] = [i % COLUMNS, Math.floor(i / COLUMNS)]
  const chance = (n: number) => { const s = Math.sin(i * 127.1 + n * 311.7) * 43758.5; return s - Math.floor(s) }
  // Corners inside are out of line, so that no two pieces look the same, and neighbours still fit.
  const corner = (cx: number, cy: number) => {
    const s = Math.sin(cx * 91.7 + cy * 47.3) * 9631.7
    const off = s - Math.floor(s) - 0.5
    return `${((cx + (cx > 0 && cx < COLUMNS ? off * 0.7 : 0)) / COLUMNS) * 100}% ${((cy + (cy > 0 && cy < ROWS ? off * 0.6 : 0)) / ROWS) * 100}%`
  }
  return {
    clipPath: `polygon(${corner(x, y)}, ${corner(x + 1, y)}, ${corner(x + 1, y + 1)}, ${corner(x, y + 1)})`,
    '--x': ((x + 0.5) / COLUMNS - 0.5) * 9 + chance(1) * 3 - 1.5,
    '--y': (y === 0 ? -1.6 : 0.6) - chance(2) * 2,
    '--turn': `${Math.round(chance(3) * 120 - 60)}deg`,
    transformOrigin: `${((x + 0.5) / COLUMNS) * 100}% ${((y + 0.5) / ROWS) * 100}%`,
  } as CSSProperties
})
const Words = ({ of: { kind, title, text } }: { of: Notice }) => <>{title && <span>{title}{(kind === 'item' || kind === 'healed' || kind === 'rested') && ':'}</span>}<b>{text}</b></>

/** So many pictures stand beside the names. More would push them out. */
const MOST_PICTURES = 4
/** What the party has gained. The program puts such a message on top. */
const Gains = ({ of: { pictures } }: { of: Notice }) => pictures.length > 0 && <span className="news-things" aria-hidden>{pictures.slice(0, MOST_PICTURES).map((it, i) => <span key={i}><ItemPicture of={it} /></span>)}</span>

/** A plain word belongs to what the player is doing, so it stands where they look. */
const isWord = ({ kind }: Notice) => kind === 'note' || kind === 'bad' || kind === 'said'

export default definePart({
  id: 'news',
  doc: 'What has just happened: found, learned, a new quest, and why something does not work.',
  show({ data: { messages }, orders }) {
    const list = (className: string, some: readonly Notice[]) => (
      <ul className={className} aria-live="polite" onPointerLeave={() => orders.hold(false)}>
        {some.map((it) => (
          <li key={it.id} data-kind={it.kind} data-gain={it.pictures.length === 0 ? undefined : it.pictures.length === 1 ? 'one' : 'many'} data-going={it.going || undefined}>
            <Gains of={it} />
            <button type="button" tabIndex={-1} data-ui-skip title="Away with it" onPointerEnter={() => orders.hold(true)} onClick={() => { orders.hold(false); orders.dismiss(it.id) }}><Words of={it} /></button>
            {it.going && SHARDS.map((style, i) => <i key={i} aria-hidden style={style}><Words of={it} /></i>)}
          </li>
        ))}
      </ul>
    )
    return <>{list('news', messages.filter((it) => !isWord(it)))}{list('news-words', messages.filter(isWord))}</>
  },
})
