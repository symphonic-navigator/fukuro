// How large the interface is. The whole page is zoomed, and everything that asks for the size of the window gets the room that is left then:
// at 150 percent a window of 1500 pixels lays itself out like one of 1000. The styles need to know nothing of it.
/** Below this many pixels of its own the interface has no layout. */
const LEAST = 320

/** The scale that is really used. A small window can't be zoomed as far, or nobody would find the way back to the slider. */
export const fittingScale = (wanted: number, width: number, height: number): number => Math.min(wanted, Math.max(1, Math.min(width, height) / LEAST))
/** A condition such as "(max-width: 860px)", for a page that is zoomed. */
export const scaledMedia = (condition: string, scale: number): string => condition.replace(/(\d*\.?\d+)(px|rem|em)\b/g, (_, n: string, unit: string) => `${Number((Number(n) * scale).toFixed(3))}${unit}`)
/** `vw` and its kin grow with the zoom. These take their place and don't. */
export const ownUnits = (css: string): string => css.replace(/url\([^)]*\)|"[^"]*"|'[^']*'|(?<![\w#.%-])(-?(?:\d+\.?\d*|\.\d+))[dsl]?(vw|vh|vmin|vmax)\b/g, (all, n?: string, unit?: string) => (unit ? `calc(${n} * var(--ui-${unit}))` : all))

let wanted = 1
let scale = 1
let watching = false
const conditions = new Map<CSSMediaRule, string>()
const seen = new WeakMap<CSSStyleSheet, number>()

export const uiScale = (): number => scale
/** From pixels of the window (`clientX`, `getBoundingClientRect`, `innerWidth`) to those that styles are written in. */
export const toUi = (pixels: number): number => pixels / scale
export const uiWidth = (): number => toUi(innerWidth)
export const uiHeight = (): number => toUi(innerHeight)

function adopt(rules: CSSRuleList): void {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule && !conditions.has(rule)) conditions.set(rule, rule.media.mediaText)
    const { style } = rule as CSSStyleRule
    if (style) {
      const own = ownUnits(style.cssText)
      if (own !== style.cssText) style.cssText = own
    }
    const { cssRules } = rule as CSSGroupingRule
    if (cssRules) adopt(cssRules)
  }
}
function adoptNew(): void {
  for (const sheet of document.styleSheets) {
    try {
      // React and Vite fill some of them later.
      if (seen.get(sheet) === sheet.cssRules.length) continue
      adopt(sheet.cssRules)
      seen.set(sheet, sheet.cssRules.length)
    } catch { /* From elsewhere: it can't be read, and it is not ours. */ }
  }
  for (const [rule, condition] of conditions) {
    if (!rule.parentStyleSheet) { conditions.delete(rule); continue }
    const now = scaledMedia(condition, scale)
    if (rule.media.mediaText !== now) rule.media.mediaText = now
  }
}
function measure(): void {
  const { style } = document.documentElement
  scale = fittingScale(wanted, innerWidth, innerHeight)
  style.setProperty('zoom', scale === 1 ? '' : String(scale))
  style.setProperty('--ui-scale', String(scale))
  const [w, h] = [uiWidth() / 100, uiHeight() / 100]
  for (const [unit, size] of Object.entries({ vw: w, vh: h, vmin: Math.min(w, h), vmax: Math.max(w, h) })) style.setProperty(`--ui-${unit}`, `${size}px`)
}
/** Sets the size of the whole interface. 1 is as it was drawn. Whoever listens to "resize" hears of it. */
export function setUiScale(to: number): void {
  if (to === wanted) return
  wanted = to
  measure()
  adoptNew()
  if (!watching) {
    watching = true
    // First of all, so that other listeners find the new measures.
    addEventListener('resize', () => { const before = scale; measure(); if (scale !== before) adoptNew() }, true)
    const isStyle = (node: Node) => /^(STYLE|LINK)$/.test(node.nodeName)
    new MutationObserver((changes) => { if (changes.some((it) => isStyle(it.target) || [...it.addedNodes].some((node) => isStyle(node) || (node instanceof Element && node.querySelector('style'))))) adoptNew() }).observe(document, { childList: true, subtree: true })
    document.addEventListener('load', (event) => { if (isStyle(event.target as Node)) adoptNew() }, true)
  }
  dispatchEvent(new Event('resize'))
}
