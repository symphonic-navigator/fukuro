import type { Report } from './recorder.ts'

const TITLES: Record<Report['kind'], string> = { error: 'Error', hang: 'Hang', gone: 'Vanished', graphics: 'Graphics lost' }
/** Fenced in Markdown, whatever is in it. */
function fenced(text: string): string {
  const fence = '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(([run]) => run.length + 1)))
  return `${fence}\n${text}\n${fence}`
}
const said = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value) ?? 'nothing').replaceAll('\n', ' ')

/** A report as Markdown, to give to somebody who was not there. `game`: the saved game to put along. */
export function reportText(report: Report, game: string | null = null): string {
  const { kind, text, step, times, at, about, stack, crumbs } = report
  return [
    `# ${TITLES[kind]}: ${text.split('\n')[0]}`,
    [`- When: ${at}${step === 'idle' ? '' : `, in "${step}"`}${times > 1 ? `, ${times} times` : ''}`, ...Object.entries(about).filter(([, value]) => value !== undefined && value !== null).map(([key, value]) => `- ${key}: ${said(value)}`)].join('\n'),
    ...(stack ? ['## Where', fenced(stack)] : []),
    ...(crumbs.length > 0 ? ['## Before that (UTC)', fenced(crumbs.join('\n'))] : []),
    ...(game ? ['## The game at that moment', fenced(game)] : []),
  ].join('\n\n') + '\n'
}
