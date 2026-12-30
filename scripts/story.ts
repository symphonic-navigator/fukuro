// pnpm story …: checks, plays and explains stories. Without a folder it takes all examples.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { checkContent, checkStory, closest, CONDITIONS, EFFECTS, EVENTS, formatProblem, INTERACTIONS, KINDS, keyOf, mindedBy, refsOf, refsOfEffect, runPlaythrough, TEMPLATES, type Kind, type Step } from '../packages/story/src/index.ts'
import { noteSpoken, voiceInventory, type VoiceInventory } from '../packages/crpg/src/index.ts'
import { spokenOfAll, voicesOfAll } from '../apps/studio/sounds-folder.ts'
import { writeSpoken } from '../apps/studio/src/game/voices.ts'
import { gameFolder, placesIn } from '../apps/studio/game-folder.ts'
import { readScripts } from '../apps/studio/scripts-folder.ts'
import { readStories } from '../apps/studio/stories-folder.ts'
import { loadProject as load, stampFolder, type Project } from '../packages/story/src/node.ts'
import { Player } from '../packages/story/src/play.ts'
import { allDefinitions, sitesOf } from '../packages/story/src/sites.ts'

const FOLDERS = process.env['FUKURO_GAME'] ? placesIn(gameFolder(), 'stories').map(({ dir }) => `${dir}/`) : ['packages/story/examples', 'packages/crpg/examples', 'stories'].map((name) => new URL(`../${name}/`, import.meta.url).pathname)
/** A story of the open game also goes by the settings in its game.yaml, and by what mods have laid over it. */
async function loadProject(path: string): Promise<Project> {
  const game = gameFolder()
  if (!placesIn(game, 'stories').some(({ dir }) => dir === dirname(resolve(path)))) return load(path)
  const { hooks, problems } = readScripts(placesIn(game, 'scripts'))
  if (problems.length > 0) throw new Error(problems.join('\n'))
  if (game.mods.length === 0) return load(path, game.settings, undefined, hooks)
  const { folders, faults } = await readStories(game)
  if (faults.length > 0) throw new Error(faults.join('\n'))
  return load(path, undefined, folders[basename(resolve(path))]!, hooks)
}
const HELP = `pnpm story <command>

  check [folder] [--json]            find mistakes, play everything through, run the playthroughs
  play <playthrough> [folder]        tell one playthrough line by line
  talk <character or dialogue> [folder]   play a conversation here
  why <id> [folder]                  who reads this and who changes it
  list <kind> [folder]               ${[...KINDS, 'conditions', 'effects', 'events', 'words', 'tags', 'hooks'].join(', ')}
  new <kind> <name> <folder>         write a small valid file
  stamp [folder]                     add permanent IDs, correct references
  lines [folder] [--missing] [--of <speaker>] [--sum] [--json]
                                     every line that somebody has to say, by speaker: ✓ recorded, ~ the text has changed since, · missing
  recorded [--fits <ID,ID>]          note in sounds/spoken.yaml what the recordings here say; --fits: the old recording is still right

A folder is one story: settings.yaml, any other YAML, and hooks.ts if it needs code.
Without a folder: everything in stories; in the engine also the examples of packages/story and packages/crpg.`

const args = process.argv.slice(2)
const RECORDINGS = new URL('../assets/heroes/files/', import.meta.url).pathname
const json = args.includes('--json')
/** Files that a mod lays over a story of the game. They are checked with that story. */
const onlyChanges = (path: string): boolean => process.env['FUKURO_GAME'] !== undefined && `${gameFolder().stories}/` !== `${dirname(path)}/` && existsSync(join(gameFolder().stories, basename(path)))
/** What stands behind a flag. */
const flag = (name: string): string | undefined => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1] }
const [command, ...rest] = args.filter((a, i) => !a.startsWith('--') && !['--of', '--fits'].includes(args[i - 1] ?? ''))
const folders = (folder: string | undefined): string[] => (folder ? [resolve(folder)] : FOLDERS.filter((dir) => existsSync(dir)).flatMap((dir) => readdirSync(dir, { withFileTypes: true }).filter((it) => it.isDirectory() && it.name !== 'node_modules').map((it) => join(dir, it.name)).filter((path) => !onlyChanges(path))))
const fail = (message: string): never => {
  console.error(message)
  process.exit(1)
}
/** The story that knows an ID. */
async function projectWith(id: string | undefined, folder: string | undefined): Promise<{ project: Project; id: string }> {
  if (!id) return fail(HELP)
  const all = await Promise.all(folders(folder).map(loadProject))
  const names = (p: Project) => [...p.content.ids(), ...p.content.optionIds(), ...p.content.objectiveIds(), ...p.content.nodes().map((n) => n.node.id)]
  for (const project of all) for (const known of names(project)) if (known === id || keyOf(known) === keyOf(id)) return { project, id: known }
  const guess = closest(id, all.flatMap(names))
  return fail(`There is no "${id}".${guess ? ` Did you mean "${guess}"?` : ''}`)
}

async function check(folder: string | undefined): Promise<void> {
  let bad = false
  const out = []
  for (const path of folders(folder)) {
    const project = await loadProject(path)
    const report = project.problems.some((p) => p.severity === 'error')
      ? { problems: checkContent(project.content), quests: [], playthroughs: [] }
      : checkStory(project.content, project)
    // What could not even be read makes others look for it in vain.
    const problems = [...project.problems, ...(project.problems.length > 0 ? report.problems.filter((p) => p.severity === 'error' && !p.code.startsWith('unknown-')) : report.problems)]
    const errors = problems.filter((p) => p.severity === 'error').length
    bad ||= errors > 0
    out.push({ folder: path, problems, quests: report.quests, playthroughs: report.playthroughs.map(({ playthrough, ok, because }) => ({ playthrough, ok, because })) })
    if (json) continue
    for (const p of problems) console.log(formatProblem(p))
    for (const q of report.quests) {
      const how = q.verdict === 'proven' ? `proven, ${q.situations} situations` : q.verdict === 'sampled' ? `only sampled: ${q.situations} situations and ${q.samples} random games. The rest is unknown` : 'not covered: other mistakes come first'
      const later = project.content.get('quest', q.quest)?.['not-built-yet']
      console.log(`${later ? '·' : q.problems > 0 ? '✗' : q.verdict === 'proven' ? '✓' : '~'} ${q.quest} (${q.cast}): ${later ? 'only planned, ' : ''}${q.problems > 0 ? 'can get stuck' : how}`)
    }
    const passed = report.playthroughs.filter((p) => p.ok).length
    console.log(`${path.split('/').at(-1)}: ${project.content.ids().length} definitions, ${report.playthroughs.length === 0 && errors > 0 ? 'playthroughs not run' : `${passed} of ${report.playthroughs.length} playthroughs pass`}, ${errors === 0 ? 'no errors' : `${errors} errors`}, ${problems.filter((p) => p.severity === 'warning').length} warnings.\n`)
  }
  if (json) console.log(JSON.stringify(out, null, 2))
  if (bad) process.exitCode = 1
}

async function play(name: string | undefined, folder: string | undefined): Promise<void> {
  const { project, id } = await projectWith(name?.includes('.') ? name : `playthrough.${name ?? ''}`, folder)
  const def = project.content.get('playthrough', id)
  const result = runPlaythrough(project.content, project.host, project.casts[def.cast ?? Object.keys(project.casts)[0]!], def)
  console.log(`${def.id}: ${def.summary}\n`)
  for (const line of result.heard) console.log(line)
  for (const p of result.problems) console.log(formatProblem(p))
  console.log(result.ok ? '\n✓ as expected' : `\n✗ ${result.because}`)
  if (!result.ok) process.exitCode = 1
}

async function talk(name: string | undefined, folder: string | undefined): Promise<void> {
  const { project, id } = await projectWith(name, folder)
  const player = Player.begin(project.content, project.host, Object.values(project.casts)[0])
  const { story } = player
  const input = createInterface({ input: process.stdin, output: process.stdout })
  const lines = input[Symbol.asyncIterator]()
  let step: Step<any> = story.talk(player.game, { with: id })
  for (;;) {
    if (step.status === 'rejected') { console.log(`(${step.because})`); break }
    if (step.status === 'question') {
      console.log(step.question.text, step.question.options.map((o) => o.id).join(' / '))
      const answer = await lines.next()
      if (answer.done) break
      step = story.answer(step.talk, answer.value.trim())
      continue
    }
    if (step.status === 'failed') {
      const { roll, again } = step
      console.log(`  ${roll.skill}: ${roll.natural} ${roll.bonus < 0 ? '-' : '+'} ${Math.abs(roll.bonus)} = ${roll.total}, not ${roll.dc}. Roll again? ${again.name}: ${again.left} left. yes / no`)
      const answer = await lines.next()
      step = !answer.done && answer.value.trim() === 'yes' ? story.again(step.talk) : story.stand(step.talk)
      continue
    }
    if (step.status !== 'talking') {
      for (const e of step.commit.events) if (!['said', 'chosen', 'talk'].includes(e.type)) console.log(`  · ${JSON.stringify(e)}`)
      for (const q of story.journal(step.commit.game)) console.log(`  journal: ${q.name} (${q.status}): ${q.text}`)
      if (step.status === 'paused') console.log(`  Something else comes first: ${JSON.stringify(story.next(step.commit.game).action)}`)
      break
    }
    const { talk: now }: { talk: Extract<Step<any>, { status: 'talking' }>['talk'] } = step
    for (const p of step.problems) console.log(formatProblem(p))
    console.log()
    for (const line of now.view.lines) console.log(`${line.voice ? project.content.nameOf(line.voice) : '…'}: ${line.text}`)
    now.view.options.forEach((o, i) => console.log(`  ${o.state === 'open' ? i + 1 : '-'}. ${o.label ? `[${o.label}] ` : ''}${o.text}${o.check ? ` [${o.check.skill}${o.check.dc === undefined ? '' : ` ${o.check.dc}`}, ${o.check.roller}${o.check.chance === undefined ? '' : `, ${Math.round(o.check.chance * 100)} %`}]` : ''}${o.because ? ` (${o.because})` : ''}`))
    process.stdout.write('> ')
    const answer = await lines.next()
    if (answer.done || answer.value.trim() === 'q') { step = story.leave(now); continue }
    if (answer.value.trim() === 'why') {
      for (const t of story.why(now)) console.log(`  ${t.option}: ${t.is}${t.by.length > 0 ? ` by ${t.by.join(', ')}` : ''} ${JSON.stringify(t.reasons)}`)
      continue
    }
    const option = now.view.options[Number(answer.value) - 1]
    if (!option) { console.log('Type the number of an option, "why" for the reasons, or "q" to walk away.'); continue }
    const next: Step<any> = story.choose(now, option.id)
    if (next.status === 'rejected') console.log(`(${next.because})`)
    else step = next
  }
  input.close()
}

async function why(name: string | undefined, folder: string | undefined): Promise<void> {
  const { project, id } = await projectWith(name, folder)
  const { content } = project
  const same = (other: string) => other === id || keyOf(other) === keyOf(id) || content.members(other).includes(id)
  const at = (def: string, path: readonly PropertyKey[]) => {
    const raw = content.sources.get(def)
    const line = raw?.line?.(path)
    return `${raw?.source ?? def}${line === undefined ? '' : `:${line}`}  ${def}`
  }
  const [reads, writes, names]: string[][] = [[], [], []]
  for (const def of allDefinitions(content)) for (const site of sitesOf(def)) {
    if (site.is === 'hook') {
      const hook = content.hooks.get(site.value.hook)
      if (hook?.reads.some(same)) reads!.push(`${at(def.id, site.path)}  through the hook ${hook.name}`)
      if (hook?.writes.some(same)) writes!.push(`${at(def.id, site.path)}  through the hook ${hook.name}`)
      continue
    }
    if (site.is === 'effect' && 'deed' in site.value) for (const it of mindedBy(content, site.value.deed)) if (same(it.state)) writes!.push(`${at(def.id, site.path)}  ${site.value.deed}: ${it.by} for ${it.of}`)
    for (const ref of site.is === 'condition' ? refsOf(site.value) : refsOfEffect(site.value)) if (same(ref.id)) (ref.writes ? writes! : site.is === 'condition' ? reads! : names!).push(`${at(def.id, [...site.path, ...ref.path])}  ${JSON.stringify(site.value)}`)
  }
  const home = content.option(id) ?? content.objective(id) ?? content.node(id)
  const def = content.has(id) ? allDefinitions(content).find((d) => d.id === id) : home
  console.log(`${id}\n${JSON.stringify(home && 'option' in home ? home.option : home && 'objective' in home ? home.objective : home && 'node' in home ? { ...home.node, options: home.node.options.map((o) => o.id) } : def, null, 2)}`)
  const option = content.option(id)?.option
  if (option) for (const c of content.all('contribution')) if ([...c.remove, ...c.lock.map((x) => x.option), ...c.reword.map((x) => x.option), ...c.replace.map((x) => x.option)].some(same)) writes!.push(`${at(c.id, [])}  changes this option`)
  console.log(`\nChanged by:\n${[...new Set(writes)].map((l) => `  ${l}`).join('\n') || '  nobody'}`)
  console.log(`\nAsked by:\n${[...new Set(reads)].map((l) => `  ${l}`).join('\n') || '  nobody'}`)
  if (names!.length > 0) console.log(`\nMentioned by:\n${[...new Set(names)].map((l) => `  ${l}`).join('\n')}`)
}

async function list(kind: string | undefined, folder: string | undefined): Promise<void> {
  if (kind === 'conditions' || kind === 'effects') {
    for (const [name, { doc, example }] of Object.entries(kind === 'conditions' ? CONDITIONS : EFFECTS)) console.log(`${name.padEnd(10)} ${doc}\n${' '.repeat(11)}${example}`)
    return
  }
  const params = (p: object) => Object.entries(p).map(([k, v]) => `${k}: ${v}`).join(', ')
  for (const path of folders(folder)) {
    const { content } = await loadProject(path)
    const { vocabulary } = content
    console.log(`# ${path.split('/').at(-1)}`)
    if (kind === 'events') for (const [name, e] of Object.entries({ ...EVENTS, ...vocabulary.events })) console.log(`${name.padEnd(12)} { ${params(e.params)} }  ${e.doc ?? ''}`)
    else if (kind === 'words') {
      console.log(`skills: ${vocabulary.skills.join(', ')}\ninteractions: ${[...INTERACTIONS, ...vocabulary.interactions].join(', ')}`)
      for (const [name, f] of Object.entries(vocabulary.facts)) console.log(`fact ${name}: ${f.kind}${f.values ? ` (${f.values.join(', ')})` : ''}  ${f.doc ?? ''}`)
      for (const [name, e] of Object.entries(vocabulary.effects)) console.log(`effect { do: ${name}, with: { ${params(e.params)} } }  ${e.doc ?? ''}`)
      for (const [name, a] of Object.entries(vocabulary.actions)) console.log(`action { start: ${name}, with: { ${params(a.params)} } } ends with ${a.outcomes.join(', ')}  ${a.doc ?? ''}`)
    } else if (kind === 'tags') for (const tag of new Set(content.all('dialogue').flatMap((d) => [...d.tags, ...d.nodes.flatMap((n) => n.tags)]))) console.log(tag)
    else if (kind === 'hooks') for (const h of content.hooks.values()) console.log(`${h.name} (${h.at}): ${h.doc} Reads ${h.reads.join(', ') || 'nothing'}, writes ${h.writes.join(', ') || 'nothing'}.`)
    else if (kind && (KINDS as readonly string[]).includes(kind.replace(/s$/, '')) ) for (const def of content.all(kind.replace(/s$/, '') as Kind)) console.log(`${def.id}  ${def.summary}`)
    else return fail(`What do you want to see? ${[...KINDS, 'conditions', 'effects', 'events', 'words', 'tags', 'hooks'].join(', ')}`)
  }
}

function create(kind: string | undefined, name: string | undefined, folder: string | undefined): void {
  if (!kind || !name || !folder || !(kind in TEMPLATES)) return fail(`pnpm story new <${KINDS.join('|')}> <name> <folder>`)
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) return fail('A name has only small letters, digits and hyphens.')
  const path = join(resolve(folder), `${name}.yaml`)
  if (existsSync(path)) return fail(`${path} is there already. Add to it by hand, or take another name.`)
  mkdirSync(resolve(folder), { recursive: true })
  writeFileSync(path, TEMPLATES[kind as Kind](name))
  stampFolder(folder)
  console.log(`Wrote ${path}. Change it, then run "pnpm story check ${folder}".`)
}

/** Every line of these stories that somebody has to say, and what the notes of the game know about its recording. */
async function inventoryOf(folder: string | undefined): Promise<VoiceInventory> {
  const stories = await Promise.all(folders(folder).map(async (path) => ({ name: basename(path), content: (await loadProject(path)).content })))
  const where = placesIn(gameFolder(), 'sounds')
  return voiceInventory({ stories, voices: voicesOfAll(where), spoken: spokenOfAll(where), here: (recording) => existsSync(join(RECORDINGS, `${recording}.mp3`)) })
}
const MARKS = { recorded: '✓', changed: '~', missing: '·' }
/** Speakers one after the other, because one voice is recorded in one go. */
async function lines(folder: string | undefined): Promise<void> {
  const all = await inventoryOf(folder)
  const of = flag('--of')
  const open = args.includes('--missing')
  if (of !== undefined && !all.speakers.some((it) => it.speaker === of)) return fail(`Nobody here is called "${of}". There are ${all.speakers.map((it) => it.speaker).join(', ')}.`)
  const speakers = all.speakers.filter((it) => (of === undefined || it.speaker === of) && (!open || it.changed + it.missing > 0))
  const wanted = all.lines.filter((it) => speakers.some(({ speaker }) => speaker === it.speaker) && (!open || it.state !== 'recorded'))
  if (json) return console.log(JSON.stringify({ speakers, lines: wanted }, null, 2))
  if (!args.includes('--sum')) for (const { speaker, name } of speakers) {
    console.log(`\n${name} (${speaker})`)
    for (const it of wanted) if (it.speaker === speaker) console.log(`  ${MARKS[it.state]} ${it.id}  ${it.text}${it.varies ? '  (changes with the hero: one recording cannot fit everybody)' : ''}${it.said === undefined ? '' : `\n      recorded was: ${it.said}`}`)
  }
  console.log()
  for (const { speaker, name, voice, lines, recorded, changed, letters } of speakers) console.log(`${lines === recorded ? '✓' : '·'} ${`${name} (${speaker})`.padEnd(44)} ${`${recorded} of ${lines}`.padStart(11)}${changed > 0 ? `, ${changed} changed` : ''}  ${letters === 0 ? '' : `${letters} letters to record`}${voice ? `  voice: ${voice}` : ''}`)
  const sum = (key: 'lines' | 'recorded' | 'letters') => speakers.reduce((n, it) => n + it[key], 0)
  console.log(`\n${sum('recorded')} of ${sum('lines')} lines are recorded, ${sum('letters')} letters are to be recorded.`)
}
/** Notes what the recordings that lie here say, so that everybody sees it who does not have them. */
async function recorded(): Promise<void> {
  const { lines } = await inventoryOf(undefined)
  const dir = gameFolder().sounds
  const [file, before] = [join(dir, 'spoken.yaml'), spokenOfAll([{ layer: 'the game', dir }])]
  const here = Object.fromEntries(lines.filter((it) => it.here).map(({ recording }) => [recording, createHash('sha256').update(readFileSync(join(RECORDINGS, `${recording}.mp3`))).digest('hex').slice(0, 12)]))
  const now = noteSpoken(lines, before, here, flag('--fits')?.split(','))
  mkdirSync(dir, { recursive: true })
  writeFileSync(file, writeSpoken(now))
  const fresh = Object.keys(now).filter((it) => now[it]!.file !== before[it]?.file)
  console.log(`${Object.keys(now).length} recordings are noted in ${file}, ${fresh.length} of them new.`)
}

switch (command) {
  case 'lines': await lines(rest[0]); break
  case 'recorded': await recorded(); break
  case 'check': await check(rest[0]); break
  case 'play': await play(rest[0], rest[1]); break
  case 'talk': await talk(rest[0], rest[1]); break
  case 'why': await why(rest[0], rest[1]); break
  case 'list': await list(rest[0], rest[1]); break
  case 'new': create(rest[0], rest[1], rest[2]); break
  case 'stamp': for (const path of folders(rest[0])) for (const file of stampFolder(path)) console.log(`stamped ${file}`); break
  default: console.log(HELP)
}
