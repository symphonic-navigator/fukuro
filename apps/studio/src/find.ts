// Finds things by a few letters: in the list of what can be put down, in long choices, and with Ctrl + K in everything.

/** The words of something: its name counts most, then the words beside it. */
export interface Findable { name: string; words?: string }

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
/** How well one word of the search fits. 0: not at all. */
function fits(word: string, name: string, words: string): number {
  if (name.startsWith(word)) return 60
  const at = name.indexOf(word)
  // The beginning of a word is more likely meant than its middle.
  if (at > 0) return /[\s\-(,.'"]/.test(name[at - 1]!) ? 40 : 20
  const beside = words.indexOf(word)
  return beside < 0 ? 0 : beside === 0 || /[\s\-(,./]/.test(words[beside - 1]!) ? 10 : 4
}
/** Those in which every word of the search is found, the best first. Without a search: all, as they are. */
export function find<T extends Findable>(search: string, items: readonly T[], limit = Infinity): T[] {
  const words = plain(search).split(/\s+/).filter(Boolean)
  if (words.length === 0) return items.slice(0, limit === Infinity ? undefined : limit)
  const found: { item: T; score: number; i: number }[] = []
  items.forEach((item, i) => {
    const [name, more] = [plain(item.name), plain(item.words ?? '')]
    let score = 0
    for (const word of words) {
      const one = fits(word, name, more)
      if (one === 0) return
      score += one
    }
    // The whole name is what somebody means, whatever else begins like it.
    if (name === words.join(' ')) score += 100
    found.push({ item, score: score - name.length / 100, i })
  })
  return found.sort((a, b) => b.score - a.score || a.i - b.i).slice(0, limit === Infinity ? undefined : limit).map(({ item }) => item)
}
