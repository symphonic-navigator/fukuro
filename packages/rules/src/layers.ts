// Layers of content: the engine at the bottom, the game above it, mods on top. Whoever lies above wins at the same name.

/** A definition as it was written. */
export interface Written {
  data: unknown
  /** Only used in messages. */
  source?: string
  /** The layer it belongs to. Without one it lies at the bottom. Those of mods are called "mod:" and the id of the mod. */
  layer?: string
}
/** Something of a lower layer that an upper one has said anew, changed, or left out. */
export interface Cover { id: string; by: string; over: string; how: 'anew' | 'changed' | 'out' }
export interface LayerFault { source: string; id: string; path: string; message: string }

type Raw = Record<string, unknown>
const isRaw = (data: unknown): data is Raw => typeof data === 'object' && data !== null && !Array.isArray(data)
const textOf = (data: unknown, key: string): string | null => (isRaw(data) && typeof data[key] === 'string' ? data[key] : null)
export const MOD = 'mod:'
/** What a layer goes without, among its definitions: `{ without: [item.club] }`. */
const leftOut = ({ data }: Written): string[] | null => (isRaw(data) && Array.isArray(data['without']) && !('id' in data) && !('change' in data) ? data['without'].map(String) : null)
/** The id of the mod, or null for the engine and the game. */
export const modOf = (layer: string | undefined): string | null => (layer?.startsWith(MOD) ? layer.slice(MOD.length) : null)
/** Whether something new of a mod carries the name of the mod: "item.frost-axe", or "frost-hall" for a file. So it never meets something of the game or of another mod. */
export const carriesName = (id: string, mod: string): boolean => id.slice(id.indexOf('.') + 1).startsWith(`${mod}-`)

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
/** Groups are filled up key by key, everything else is replaced, and null takes something away. */
export function fill(below: Raw, above: Raw): Raw {
  const result: Raw = { ...below }
  for (const [key, value] of Object.entries(above)) {
    if (value === null) delete result[key]
    else result[key] = isRaw(value) && isRaw(result[key]) ? fill(result[key], value) : value
  }
  return result
}
/** `change: <id>` with what is different. "add" and "drop" change lists entry by entry. */
function changed(below: Raw, { change: _, add, drop, ...fields }: Raw, report: (path: string, message: string) => void): Raw {
  const result = fill(below, fields)
  const list = (from: unknown, word: 'add' | 'drop', act: (now: unknown[], entries: unknown[], key: string) => unknown[]) => {
    if (from === undefined) return
    if (!isRaw(from)) return report(word, 'needs the names of lists, such as { features: [feature.dodge] }')
    for (const [key, entries] of Object.entries(from)) {
      const now = result[key] ?? []
      if (!Array.isArray(entries) || !Array.isArray(now)) report(`${word}.${key}`, 'is no list. Say it without "add" or "drop"')
      else result[key] = act(now, entries, key)
    }
  }
  list(drop, 'drop', (now, entries, key) => {
    for (const entry of entries) if (!now.some((it) => same(it, entry))) report(`drop.${key}`, `there is no ${JSON.stringify(entry)} to take away`)
    return now.filter((it) => !entries.some((entry) => same(it, entry)))
  })
  list(add, 'add', (now, entries) => [...now, ...entries.filter((entry) => !now.some((it) => same(it, entry)))])
  return result
}

/** Lays them on top of each other, in the order in which the layers first appear. What is left has every id once, unless one layer says something twice. `bottom`: what the lowest layer is called in messages. */
export function lay<T extends Written>(definitions: readonly T[], { bottom = 'the engine', near = () => undefined }: { bottom?: string; /** Something with a similar name, for messages. */ near?: (id: string, all: Iterable<string>) => string | undefined } = {}): { definitions: T[]; covers: Cover[]; faults: LayerFault[] } {
  const layers = new Map<string | undefined, T[]>()
  for (const it of definitions) layers.set(it.layer, [...(layers.get(it.layer) ?? []), it])
  // Nothing can lie below the bottom, wherever it stands in the list.
  const order = [...(layers.has(undefined) ? [undefined] : []), ...[...layers.keys()].filter((it) => it !== undefined)]
  const laid = new Map<string, T>()
  /** Without an id, or twice in the same layer. Somebody else says what is wrong with them. */
  const loose: T[] = []
  const covers: Cover[] = []
  const faults: LayerFault[] = []
  for (const layer of order) {
    const mod = modOf(layer)
    const [name, own] = [mod ?? layer ?? bottom, new Set<string>()]
    const covering = (id: string, how: Cover['how']) => { covers.push({ id, by: name, over: modOf(laid.get(id)!.layer) ?? laid.get(id)!.layer ?? bottom, how }) }
    const changes: T[] = []
    // "school.*" stands for all of a kind.
    const all = (id: string): string[] => { const found = id.endsWith('.*') ? [...laid.keys()].filter((it) => it.startsWith(id.slice(0, -1))) : []; return found.length > 0 ? found : [id] }
    for (const it of layers.get(layer)!) for (const id of (leftOut(it) ?? []).flatMap(all)) {
      if (laid.has(id)) { covering(id, 'out'); laid.delete(id); continue }
      const guess = near(id, laid.keys())
      faults.push({ source: it.source ?? name, id, path: 'without', message: `there is nothing to leave out here${guess ? `, did you mean "${guess}"?` : ''}` })
    }
    for (const it of layers.get(layer)!) {
      if (leftOut(it)) continue
      const id = textOf(it.data, 'id')
      if (id === null && textOf(it.data, 'change') !== null) { changes.push(it); continue }
      if (id === null || own.has(id)) { loose.push(it); continue }
      own.add(id)
      if (laid.has(id)) covering(id, 'anew')
      else if (mod !== null && !carriesName(id, mod)) faults.push({ source: it.source ?? name, id, path: 'id', message: `something new of a mod carries its name: "${id.slice(0, id.indexOf('.') + 1)}${mod}-${id.slice(id.indexOf('.') + 1)}"` })
      laid.set(id, it)
    }
    for (const it of changes) {
      const id = textOf(it.data, 'change')!
      const below = laid.get(id)
      const report = (path: string, message: string) => { faults.push({ source: it.source ?? name, id, path, message }) }
      if (!below) { const guess = near(id, laid.keys()); report('change', `there is nothing to change here${guess ? `, did you mean "${guess}"?` : ''}`); continue }
      if (own.has(id)) { report('change', `it is defined beside it, in ${below.source ?? name}. Change it there`); continue }
      covering(id, 'changed')
      laid.set(id, { ...below, data: changed(below.data as Raw, it.data as Raw, report), ...(it.source === undefined ? {} : { source: it.source }), ...(layer === undefined ? {} : { layer }) })
    }
  }
  return { definitions: [...laid.values(), ...loose], covers, faults }
}

/** The same for whatever has a name and no parts of its own: files by name, scripts by name. The upper one wins. */
export function layNames<T>(layers: readonly { layer: string; things: Readonly<Record<string, T>> }[], what: string, below: readonly string[] = []): { things: Record<string, T>; covers: Cover[]; faults: string[] } {
  const things: Record<string, T> = {}
  const from: Record<string, string> = {}
  const covers: Cover[] = []
  const faults: string[] = []
  for (const { layer, things: own } of layers) {
    const mod = modOf(layer)
    for (const [name, thing] of Object.entries(own)) {
      if (Object.hasOwn(things, name)) covers.push({ id: `${what}/${name}`, by: mod ?? layer, over: from[name]!, how: 'anew' })
      else if (below.includes(name)) covers.push({ id: `${what}/${name}`, by: mod ?? layer, over: 'the engine', how: 'anew' })
      else if (mod !== null && !carriesName(name, mod)) faults.push(`${what}/${name}: something new of a mod carries its name: "${mod}-${name}".`)
      things[name] = thing
      from[name] = mod ?? layer
    }
  }
  return { things, covers, faults }
}
