// The text of a file, with colours, folding, search and marks where something is wrong. CodeMirror does the work.
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { css } from '@codemirror/lang-css'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { markdown } from '@codemirror/lang-markdown'
import { yaml } from '@codemirror/lang-yaml'
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language'
import { lintGutter, setDiagnostics } from '@codemirror/lint'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { EditorSelection, EditorState } from '@codemirror/state'
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { useEffect, useRef } from 'react'
import type { FileProblem } from '../project.ts'

const colours = HighlightStyle.define([
  { tag: [tags.propertyName, tags.definition(tags.propertyName), tags.attributeName], color: '#8fd8c9' }, { tag: [tags.string, tags.special(tags.string)], color: '#f0c987' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: '#f2947f' }, { tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: '#e79ac0' },
  { tag: [tags.comment, tags.meta], color: '#9f8b84', fontStyle: 'italic' }, { tag: [tags.typeName, tags.className, tags.tagName], color: '#b9a7f0' },
  { tag: [tags.function(tags.variableName), tags.labelName], color: '#a9cdf5' }, { tag: tags.heading, color: '#f3e9d8', fontWeight: '800' }, { tag: [tags.link, tags.url], color: '#8fd8c9', textDecoration: 'underline' }, { tag: tags.strong, fontWeight: '800' }, { tag: tags.emphasis, fontStyle: 'italic' },
])
const looks = EditorView.theme({
  '&': { height: '100%', fontSize: '14px', backgroundColor: 'var(--color-ground)' }, '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'ui-monospace, "JetBrains Mono", "Cascadia Code", Menlo, Consolas, monospace', lineHeight: '1.55' },
  '.cm-gutters': { backgroundColor: 'var(--color-ground)', color: '#8d7770', border: 'none' }, '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: '#ffffff0b' },
  '.cm-cursor': { borderLeftColor: 'var(--color-jade)', borderLeftWidth: '2px' }, '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: '#58c9b440 !important' },
  '.cm-selectionMatch': { backgroundColor: '#58c9b426' }, '.cm-searchMatch': { backgroundColor: '#d9b45f55' }, '.cm-searchMatch-selected': { backgroundColor: '#d9b45faa' },
  '.cm-panels, .cm-tooltip': { backgroundColor: 'var(--color-panel)', color: 'var(--color-bone)', borderColor: 'var(--color-line)' }, '.cm-panel input, .cm-panel button': { background: 'var(--color-raised)', border: '1px solid var(--color-line)', borderRadius: '4px', padding: '2px 8px' },
}, { dark: true })

const languageOf = (path: string) => /\.ya?ml$/.test(path) ? yaml() : /\.(tsx?|js)$/.test(path) ? javascript({ jsx: /x$/.test(path), typescript: !path.endsWith('.js') }) : path.endsWith('.css') ? css() : path.endsWith('.json') ? json() : path.endsWith('.md') ? markdown() : []
/** Prose and conversations are read, not scrolled sideways. */
const wraps = (path: string) => /\.(md|txt|ya?ml)$/.test(path)
/** The name under a place in the text, such as "creature.wolf" or "ask-for-work~x1y2z3". */
function nameAt(state: EditorState, at: number): string {
  const line = state.doc.lineAt(at)
  for (const word of line.text.matchAll(/[\w][\w.~-]*/g)) if (word.index <= at - line.from && at - line.from <= word.index + word[0].length) return word[0].replace(/~\w+$|\.$/g, '')
  return ''
}

export interface CodeTextProps {
  path: string; text: string; fixed: boolean; problems: readonly FileProblem[]; goal: { line: number; times: number }
  onText(text: string): void; onLine(line: number): void; onSave(): void; onFollow(name: string): void; onUses(name: string): void
}
/** Give it a `key` with the path: every file has an undo history of its own. */
export function CodeText(props: CodeTextProps) {
  const { path, text, fixed, problems, goal } = props
  const ref = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const now = useRef(props)
  now.current = props
  useEffect(() => {
    const go = (use: 'onFollow' | 'onUses') => (it: EditorView) => { now.current[use](nameAt(it.state, it.state.selection.main.head)); return true }
    const it = new EditorView({
      parent: ref.current!,
      state: EditorState.create({ doc: text, extensions: [
        lineNumbers(), foldGutter(), lintGutter(), highlightSpecialChars(), history(), drawSelection(), indentOnInput(), bracketMatching(), highlightActiveLine(), highlightActiveLineGutter(), highlightSelectionMatches(), search({ top: true }),
        syntaxHighlighting(colours), looks, languageOf(path), EditorState.tabSize.of(2), EditorState.readOnly.of(fixed), ...(wraps(path) ? [EditorView.lineWrapping] : []),
        EditorView.contentAttributes.of({ 'aria-label': path, spellcheck: 'false' }),
        keymap.of([{ key: 'Mod-s', preventDefault: true, run: () => { now.current.onSave(); return true } }, { key: 'F12', preventDefault: true, run: go('onFollow'), shift: go('onUses') }, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...defaultKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) now.current.onText(update.state.doc.toString())
          if (update.selectionSet || update.docChanged) now.current.onLine(update.state.doc.lineAt(update.state.selection.main.head).number)
        }),
        EditorView.domEventHandlers({ mousedown: (event, here) => {
          if (!(event.ctrlKey || event.metaKey) || event.button !== 0) return false
          const at = here.posAtCoords({ x: event.clientX, y: event.clientY })
          const name = at === null ? '' : nameAt(here.state, at)
          if (!name) return false
          event.preventDefault()
          now.current.onFollow(name)
          return true
        } }),
      ] }),
    })
    view.current = it
    return () => { it.destroy(); view.current = null }
  }, [])
  useEffect(() => {
    const it = view.current!
    if (it.state.doc.toString() !== text) it.dispatch({ changes: { from: 0, to: it.state.doc.length, insert: text } })
  }, [text])
  useEffect(() => {
    const { state } = view.current!
    const marks = problems.filter((p) => p.line !== undefined && !p.path).map((p) => {
      const line = state.doc.line(Math.min(p.line!, state.doc.lines))
      return { from: line.from + (/^\s*/.exec(line.text)?.[0].length ?? 0), to: line.to, severity: p.stops ? 'error' as const : 'warning' as const, message: p.text }
    })
    view.current!.dispatch(setDiagnostics(state, marks))
  }, [problems])
  useEffect(() => {
    const it = view.current!
    const line = it.state.doc.line(Math.min(Math.max(1, goal.line), it.state.doc.lines))
    it.dispatch({ selection: EditorSelection.cursor(line.from), effects: EditorView.scrollIntoView(line.from, { y: 'center' }) })
    it.focus()
  }, [goal.times])
  return <div ref={ref} className="h-full min-h-0 overflow-hidden" />
}
