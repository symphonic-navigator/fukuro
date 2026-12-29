// Runs hooks and holds them to what they declare.
import { evaluate, ownersOf, totals, valueOf, type Reader } from './conditions.ts'
import type { StoryContent } from './content.ts'
import type { Draft } from './draft.ts'
import type { AnyHook, HookReader } from './hooks.ts'
import { keyOf } from './names.ts'
import { refsOf, refsOfEffect } from './refs.ts'
import type { Condition, Effect, HookUse } from './schema.ts'

export const covers = (content: StoryContent, declared: readonly string[], id: string): boolean =>
  declared.some((d) => d === id || keyOf(d) === keyOf(id) || content.members(d).includes(id))

function readerFor<W>(hook: AnyHook, params: unknown, r: Reader<W>, asked: (condition: Condition) => void): HookReader<any> {
  const { content } = r
  const allow = (id: string) => {
    if (!covers(content, hook.reads, id)) throw new Error(`it looks at ${id}, but "reads" does not say so`)
  }
  return {
    params,
    speaker: r.asker.speaker ?? '',
    state(id, of, toward) {
      allow(id)
      const def = content.get('state', id)
      const owner = ownersOf(r, def, of, toward)[0]
      return owner === undefined ? null : valueOf(r, def, owner)
    },
    test(condition) {
      for (const ref of refsOf(condition)) allow(ref.id)
      asked(condition)
      return evaluate(condition, r).met
    },
    held(id) {
      allow(id)
      const now = totals(r)
      return content.members(id).filter((item) => (now.get(item) ?? 0) > 0)
    },
    name: (id) => content.nameOf(id),
  }
}
export function mayWrite(content: StoryContent, hook: AnyHook, effects: readonly Effect[], also: readonly string[] = []): void {
  for (const effect of effects) for (const ref of refsOfEffect(effect)) {
    if (ref.writes && !covers(content, [...hook.writes, ...also], ref.id)) throw new Error(`it changes ${ref.id}, but "writes" does not say so`)
  }
}
/** Runs a hook of the right kind. Whatever goes wrong is reported, and nothing of it is kept. */
export function runHook<W, T>(draft: Draft<W>, use: HookUse, at: AnyHook['at'], r: Reader<W>, run: (hook: AnyHook, base: HookReader<any>) => T): T | null {
  const hook = draft.content.hooks.get(use.hook)
  if (!hook) {
    draft.problem('unknown-hook', `There is no hook "${use.hook}".`, use.hook)
    return null
  }
  if (hook.at !== at) return null
  try {
    return run(hook, readerFor(hook, hook.params.parse(use.params), r, (condition) => draft.engine.asked?.(use, condition)))
  } catch (error) {
    draft.problem('hook-failed', `The hook "${use.hook}" was skipped: ${error instanceof Error ? error.message : String(error)}.`, use.hook)
    return null
  }
}
