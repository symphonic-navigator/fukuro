// The games on this computer: in the working folder "games" of the engine, and beside the engine. What the Studio may do with them, for the development server and for the desktop program.
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { ENGINE, gameFolder, readGameInfo } from './game-folder.ts'
import { explained, Plain, Repository, run } from './projects-git.ts'
import { tidy } from './projects-tidy.ts'
import { readScenes, type Answer } from './scenes-folder.ts'
import type { GameProject, Outcome, ProjectsState, Side, Wish, Work } from './src/projects.ts'
import { leavesOf, type SceneBranch } from './src/scene-tree.ts'

/** The working folder. Git does not look into it. */
export const GAMES = 'games'
/** Inside of it, the engine under the name that games know. So "../fukuro" is right there too, as it is beside the engine. */
const LINK = 'fukuro'
const CHOSEN = '.open'
const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/
export const PROJECTS_LIMIT = 1_000_000

interface Place { id: string; dir: string }
const real = (dir: string) => { try { return realpathSync(dir) } catch { return resolve(dir) } }
const isGame = (dir: string) => existsSync(join(dir, 'game.yaml'))
const foldersIn = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).filter((name) => NAME.test(name) && statSync(join(dir, name), { throwIfNoEntry: false })?.isDirectory()).sort() : [])

function places(engine: string): Place[] {
  const home = real(engine)
  const [games, beside] = [join(engine, GAMES), dirname(resolve(engine))]
  return [
    { id: 'engine', dir: resolve(engine) },
    ...foldersIn(games).filter((name) => name !== LINK && real(join(games, name)) !== home).map((name) => ({ id: `${GAMES}/${name}`, dir: join(games, name) })),
    ...foldersIn(beside).filter((name) => real(join(beside, name)) !== home && isGame(join(beside, name))).map((name) => ({ id: `beside/${name}`, dir: join(beside, name) })),
  ]
}
/** The game that was opened last in the Studio, or null for the engine itself. */
export function chosenGame(engine: string = ENGINE): string | null {
  const file = join(engine, GAMES, CHOSEN)
  if (!existsSync(file)) return null
  const place = places(engine).find((it) => it.id === readFileSync(file, 'utf8').trim())
  if (!place || place.id === 'engine') return null
  try { return gameFolder(place.dir).dir } catch (error) {
    console.error(`The game that was open last cannot be opened, so here is the engine.\n${(error as Error).message}`)
    return null
  }
}
/** Makes the working folder, with the engine inside of it as a link. */
export function workingFolder(engine: string = ENGINE): string {
  const dir = join(engine, GAMES)
  mkdirSync(dir, { recursive: true })
  const link = join(dir, LINK)
  if (real(link) === real(engine)) return dir
  const there = lstatSync(link, { throwIfNoEntry: false })
  if (there && !there.isSymbolicLink()) throw new Plain(`${link} has to be a link to the engine. Something else is in its place.`)
  if (there) rmSync(link)
  symlinkSync(process.platform === 'win32' ? resolve(engine) : '..', link, process.platform === 'win32' ? 'junction' : 'dir')
  return dir
}

/** What people type or copy from GitHub, as an address for Git and a name for the folder. `like`: how the engine reaches GitHub. */
export function addressOf(typed: string, like: string | null = null): { address: string; name: string } {
  let address = typed.trim()
  const github = /^(?:https:\/\/(?:www\.)?github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:tree|blob|pulls?|issues|actions|commits)\b.*)?\/?$/.exec(address)
  if (github) address = like?.startsWith('git@github.com:') ? `git@github.com:${github[1]}/${github[2]}.git` : `https://github.com/${github[1]}/${github[2]}.git`
  if (/^https:\/\/[^/]*@/.test(address)) throw new Plain('Please leave out the name and the password. Git has its own place for them.')
  if (!/^(https:\/\/[\w.-]+(:\d+)?\/[\w./~-]+|ssh:\/\/([\w.-]+@)?[\w.-]+(:\d+)?\/[\w./~-]+|[\w][\w.-]*@[\w][\w.-]*:[\w./~-]+)$/.test(address) || /[:/]-/.test(address)) throw new Plain('This is no address of a repository. It looks like https://github.com/somebody/a-game, or somebody/a-game.')
  const name = basename(address.replace(/\/+$/, '')).replace(/^.*:/, '').replace(/\.git$/, '')
  if (!NAME.test(name)) throw new Plain('The name of this repository cannot be the name of a folder here.')
  return { address, name }
}

/** What differs between the development server and the desktop program. */
export interface House {
  /** Shows another game, or the same one with its new files. */
  show(dir: string): Promise<void>
  /** The engine has new files. `packages`: also new packages. Says what the person still has to do, or null. */
  renewed(packages: boolean): Promise<string | null>
}
interface Ways {
  engine?: string
  /** The folder of the game that is open. */
  open: () => string
  house: House
  install?: (dir: string, engine: boolean) => Promise<void>
  address?: typeof addressOf
  tidy?: typeof tidy
}
async function install(dir: string, engine: boolean): Promise<void> {
  if (!existsSync(join(dir, 'package.json'))) return
  const locked = existsSync(join(dir, 'pnpm-lock.yaml'))
  // A game in "games" lies inside the workspace of the engine, but is no part of it.
  const alone = !engine && !existsSync(join(dir, 'pnpm-workspace.yaml'))
  const { code, out, err } = await run('pnpm', ['install', ...(locked ? ['--frozen-lockfile'] : []), ...(engine ? [] : ['--ignore-scripts']), ...(alone ? ['--ignore-workspace'] : [])], dir, 20 * 60_000)
  if (code !== 0) throw new Plain(`The packages could not be fetched. pnpm says: ${`${out}\n${err}`.trim().split('\n').slice(-3).join(' ')}`)
}
/** Outlives the development server when it starts anew to show another game. */
const board = ((globalThis as { [key: symbol]: unknown })[Symbol.for('fukuro.projects')] ??= { busy: null, last: null }) as Work
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export class Projects {
  #engine: string
  #ways: Ways
  #install: (dir: string, engine: boolean) => Promise<void>
  #work: Work
  #running: Promise<void> = Promise.resolve()
  constructor(ways: Ways, work: Work = board) {
    this.#engine = ways.engine ?? ENGINE
    this.#ways = ways
    this.#install = ways.install ?? install
    this.#work = work
  }
  #places(): Place[] {
    const all = places(this.#engine)
    const open = this.#ways.open()
    return all.some((it) => real(it.dir) === real(open)) ? all : [...all, { id: 'open', dir: open }]
  }
  #place(id: unknown): Place {
    const place = this.#places().find((it) => it.id === id)
    if (!place) throw new Plain('This project is not there any more.')
    return place
  }
  async #repository(id: unknown): Promise<{ place: Place; repository: Repository }> {
    const place = this.#place(id)
    const repository = await Repository.in(place.dir)
    if (!repository) throw new Plain(`${place.dir} has no Git repository of its own.`)
    return { place, repository }
  }
  #isOpen(dir: string): boolean { return real(dir) === real(this.#ways.open()) }
  async state(): Promise<ProjectsState> {
    const projects = await Promise.all(this.#places().map(async ({ id, dir }): Promise<GameProject> => {
      const [engine, git] = [id === 'engine', await Repository.in(dir).then((it) => it?.state() ?? null).catch(() => null)]
      const about = { id, dir, engine, open: this.#isOpen(dir), git }
      try { return { ...about, name: engine ? 'Fukuro, the engine' : readGameInfo(readFileSync(join(dir, 'game.yaml'), 'utf8')).name } } catch (error) {
        return { ...about, name: basename(dir), problem: isGame(dir) ? `game.yaml: ${(error as Error).message}` : 'There is no game.yaml in it, so it is no game yet.' }
      }
    }))
    return { ...this.#work, projects }
  }

  /** All games with their scenes, for the tree. Folders that are no game are left out. */
  scenes(): SceneBranch[] {
    return this.#places().filter(({ dir }) => isGame(dir)).map(({ id, dir }) => {
      const about = { id, open: this.#isOpen(dir) }
      try {
        const info = readGameInfo(readFileSync(join(dir, 'game.yaml'), 'utf8'))
        return { ...about, game: info.id, name: info.name, scenes: leavesOf(readScenes(join(dir, 'scenes')), info.start) }
      } catch (error) {
        return { ...about, game: '', name: basename(dir), scenes: [], problem: `game.yaml: ${(error as Error).message}` }
      }
    })
  }

  /** Answers one request of the Studio. GET: how things stand; "scenes": the games with their scenes; "work": only what is going on. POST: a wish. It begins at once and goes on alone. */
  async answer(method: string, name: string, body: string): Promise<Answer> {
    if (method === 'GET' && name === '') return { status: 200, body: await this.state() }
    if (method === 'GET' && name === 'scenes') return { status: 200, body: this.scenes() }
    if (method === 'GET' && name === 'work') return { status: 200, body: this.#work }
    if (method !== 'POST' || name !== '') return { status: 400, body: { problem: 'The Studio does not know this.' } }
    let wish: Wish
    try { wish = readWish(JSON.parse(body)) } catch { return { status: 400, body: { problem: 'The Studio does not know this.' } } }
    if (this.#work.busy !== null) return { status: 409, body: { problem: `One thing after the other: ${this.#work.busy}` } }
    Object.assign(this.#work, { busy: BUSY[wish.do], last: null })
    const about = 'id' in wish ? { id: wish.id } : {}
    this.#running = this.#do(wish).then(
      (last) => { this.#work.last = { ...about, ...last } },
      (error: unknown) => {
        if (!(error instanceof Plain)) console.error(error)
        this.#work.last = { ...about, text: error instanceof Plain ? error.message : `That did not work: ${(error as Error).message}`, bad: true }
      },
    ).finally(() => { this.#work.busy = null })
    return { status: 202, body: { ...this.#work } }
  }
  /** Until the wish that was begun has come to its end. */
  done(): Promise<void> { return this.#running }

  async #do(wish: Wish): Promise<Outcome> {
    switch (wish.do) {
      case 'look': return this.#look()
      case 'connect': return this.#connect(wish.address)
      case 'open': return this.#open(this.#place(wish.id))
      case 'get': {
        const { place, repository } = await this.#repository(wish.id)
        const { news, files, kept } = await repository.get()
        if (news === 0) return { text: 'You have the newest version.' }
        return { text: `${plural(news, 'new version')}, ${plural(files.length, 'file')}.${kept ? ' Your own changes were in the way, so they are a commit now, joined with the new ones. Send them when you like.' : ''}${await this.#renewed(place, files)}` }
      }
      case 'send': {
        const { place, repository } = await this.#repository(wish.id)
        if (place.id === 'engine') throw new Plain('Changes to the engine go into a branch of their own, so that somebody looks at them first.')
        const { skipped, ready } = this.#tidying(place)
        const { sent, news, files } = await repository.send(wish.message, ready)
        const more = await this.#renewed(place, files)
        return { text: sent === 0 ? `There is nothing to send.${more}` : `Sent.${news > 0 ? ` ${plural(news, 'new version')} from others came in and ${news === 1 ? 'is' : 'are'} joined with yours.` : ''}${more}${skippedWords(skipped)}` }
      }
      case 'aside': {
        const { place, repository } = await this.#repository(wish.id)
        const { skipped, ready } = this.#tidying(place)
        const { name, link } = await repository.aside(wish.message, ready)
        return { text: `Sent as the branch ${name}. Somebody can join it now: tell Claude its name, or make a pull request. Here everything stays as it is.${skippedWords(skipped)}`, ...(link ? { link } : {}) }
      }
      case 'settle': {
        const { place, repository } = await this.#repository(wish.id)
        const { files, kept } = await repository.settle(wish.choices)
        return { text: `Both versions are joined, as you chose. Send it when you like. Yours from before stays in the branch ${kept}.${await this.#renewed(place, files)}` }
      }
    }
  }
  /** Before something is sent. `skipped` fills with what could not be done. */
  #tidying({ id, dir }: Place) {
    const skipped = new Set<string>()
    return { skipped, ready: async (files: readonly string[]) => { for (const it of await (this.#ways.tidy ?? tidy)(dir, id === 'engine', files)) skipped.add(it) } }
  }
  async #look(): Promise<Outcome> {
    const failed = (await Promise.all(this.#places().map(async ({ dir }) => {
      try { return await (await Repository.in(dir))?.look(), null } catch (error) { return `${basename(dir)}: ${error instanceof Plain ? error.message : 'did not work.'}` }
    }))).filter((it) => it !== null)
    return failed.length > 0 ? { text: failed.join('\n'), bad: true } : { text: 'Looked at the server.' }
  }
  async #connect(typed: string): Promise<Outcome> {
    const like = await Repository.in(this.#engine).then((it) => it?.state()).catch(() => undefined)
    const { address, name } = (this.#ways.address ?? addressOf)(typed, like?.server ? (await engineAddress(this.#engine)) : null)
    if (name.toLowerCase() === LINK) throw new Plain('This is the engine. You have it already.')
    const games = workingFolder(this.#engine)
    const to = join(games, name)
    const same = this.#places().find((it) => basename(it.dir) === name)
    if (same || existsSync(to)) throw new Plain(`There is a folder with this name already: ${same?.dir ?? to}`)
    const fresh = join(games, '.connecting')
    rmSync(fresh, { recursive: true, force: true })
    try {
      const { code, err } = await run('git', ['-c', 'protocol.ext.allow=never', 'clone', '--quiet', '--', address, fresh], games, 30 * 60_000)
      if (code !== 0) throw new Plain(explained(err))
      if (!isGame(fresh)) throw new Plain('This repository is no game: it has no game.yaml. How to begin one: docs/cookbook/start-a-game.md in the engine.')
      renameSync(fresh, to)
    } finally {
      rmSync(fresh, { recursive: true, force: true })
    }
    const id = `${GAMES}/${name}`
    try { await this.#install(to, false) } catch (error) { return { id, text: `The game is here, but not everything it needs. ${(error as Error).message}`, bad: true } }
    return { id, text: `The game is here, in ${to}.` }
  }
  async #open({ id, dir }: Place): Promise<Outcome> {
    let name: string
    try { ({ name } = gameFolder(dir)) } catch (error) { throw new Plain((error as Error).message) }
    if (id !== 'open') writeFileSync(join(workingFolder(this.#engine), CHOSEN), `${id}\n`)
    if (id !== 'engine' && !existsSync(join(dir, 'node_modules'))) await this.#install(dir, false)
    await this.#ways.house.show(dir)
    return { text: `${name} is open.` }
  }
  /** New files came in. Says what else there is to know, with a space before it. */
  async #renewed({ id, dir }: Place, files: readonly string[]): Promise<string> {
    if (files.length === 0) return ''
    const engine = id === 'engine'
    const packages = files.some((file) => /(^|\/)(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml)$/.test(file))
    if (packages) await this.#install(dir, engine)
    if (engine) return ((it) => (it ? ` ${it}` : ''))(await this.#ways.house.renewed(packages))
    if (!this.#isOpen(dir)) return ''
    try { gameFolder(dir) } catch (error) { throw new Plain(`The new files are here, but the game cannot be shown with them. ${(error as Error).message}`) }
    await this.#ways.house.show(dir)
    return ''
  }
}
const skippedWords = (skipped: ReadonlySet<string>) => (skipped.size === 0 ? '' : `\n\nSkipped, so the checks on the server may complain:\n${[...skipped].join('\n')}`)
const engineAddress = async (dir: string) => (await run('git', ['remote', 'get-url', 'origin'], dir)).out.trim()
const BUSY: Record<Wish['do'], string> = { look: 'Asking the server what is new …', connect: 'Fetching the game. The first time takes a while …', open: 'Opening the game …', get: 'Getting the newest version …', send: 'Sending your changes …', aside: 'Sending your changes as a branch …', settle: 'Joining both versions …' }

/** Takes from a request only what a wish may have. Throws if it is none. */
function readWish(it: Record<string, unknown>): Wish {
  const text = (value: unknown, most: number): string => {
    if (typeof value !== 'string' || value.length > most || value.includes('\0')) throw new Error('no text')
    return value
  }
  switch (it['do']) {
    case 'look': return { do: 'look' }
    case 'connect': return { do: 'connect', address: text(it['address'], 500) }
    case 'open': case 'get': return { do: it['do'], id: text(it['id'], 200) }
    case 'send': case 'aside': return { do: it['do'], id: text(it['id'], 200), message: text(it['message'], 5000) }
    case 'settle': {
      const choices = Object.entries(it['choices'] as object)
      if (!choices.every((entry): entry is [string, Side] => entry[1] === 'mine' || entry[1] === 'theirs')) throw new Error('no choice')
      return { do: 'settle', id: text(it['id'], 200), choices: Object.fromEntries(choices) }
    }
    default: throw new Error('no wish')
  }
}
