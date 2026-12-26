// What is wrong, for people and for machines.
export interface Problem {
  /** Stable: tests and agents may rely on it. */
  code: string
  severity: 'error' | 'warning' | 'note'
  message: string
  /** The definition it is about. */
  id?: string
  file?: string
  line?: number
  path?: string
  /** What to do about it. */
  fix?: string
}
export function formatProblem(p: Problem): string {
  const where = p.file ? `${p.file}${p.line ? `:${p.line}` : ''}` : (p.id ?? 'story')
  return `${where}: ${p.severity} ${p.code}: ${p.file && p.id ? `${p.id}: ` : ''}${p.message}${p.fix ? `\n    → ${p.fix}` : ''}`
}
