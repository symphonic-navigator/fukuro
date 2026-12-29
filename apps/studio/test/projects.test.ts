// The projects of the Studio, with real repositories: nobody's work gets lost, and nothing but the fixed wishes runs.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { serveLocally } from '../local-api.ts'
import { addressOf, chosenGame, Projects, workingFolder } from '../projects-folder.ts'
import { explained, withoutSecrets } from '../projects-git.ts'
import { tidy } from '../projects-tidy.ts'
import { standing, type GitState, type Outcome, type Wish } from '../src/projects.ts'
import type { SceneBranch } from '../src/scene-tree.ts'

let root: string
beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'fukuro-projects-')))
  // No setting of whoever runs the tests counts.
  writeFileSync(join(root, 'gitconfig'), '[user]\n name = Ada\n email = ada@example.org\n[init]\n defaultBranch = master\n')
  vi.stubEnv('GIT_CONFIG_GLOBAL', join(root, 'gitconfig'))
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1')
})
afterEach(() => { vi.unstubAllEnvs(); rmSync(root, { recursive: true, force: true }) })

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const write = (dir: string, files: Record<string, string | null>) => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    if (text === null) rmSync(join(dir, path))
    else writeFileSync(join(dir, path), text)
  }
}
const commit = (dir: string, files: Record<string, string | null>) => { write(dir, files); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'x') }
const read = (dir: string, path: string) => readFileSync(join(dir, path), 'utf8')

/** An engine, a game on a server, the same game with somebody else, and with us in the working folder. */
async function house() {
  const [engine, server, other] = [join(root, 'home/fukuro'), join(root, 'server/tale.git'), join(root, 'other')]
  mkdirSync(engine, { recursive: true })
  git(engine, 'init', '-q')
  commit(engine, { 'game.yaml': 'id: fukuro\nname: Fukuro\n', '.gitignore': '/games/\n' })
  mkdirSync(join(root, 'server'))
  git(root, 'init', '-q', '--bare', server)
  git(root, 'clone', '-q', server, other)
  commit(other, { 'game.yaml': 'id: tale\nname: The Tale\n', 'scenes/inn.yaml': 'one\ntwo\nthree\n', 'scenes/mill.yaml': 'mill\n' })
  git(other, 'push', '-q', 'origin', 'master')
  let open = engine
  const shown: string[] = []
  const installed: string[] = []
  /** What stands for the stamp and the search: the vectors have to match the texts. */
  const tidy = { calls: [] as string[][], skipped: [] as string[], work: (_dir: string): void => undefined }
  const all = new Projects({
    engine, open: () => open,
    house: { show: async (dir) => { shown.push(dir); open = dir }, renewed: async (packages) => (packages ? 'start again' : null) },
    install: async (dir) => { installed.push(dir) },
    tidy: async (dir, _, files) => { tidy.calls.push([...files]); tidy.work(dir); return tidy.skipped },
    address: (typed) => ({ address: typed, name: 'tale' }),
  }, { busy: null, last: null })
  const ask = async (wish: Wish): Promise<Outcome> => {
    expect((await all.answer('POST', '', JSON.stringify(wish))).status).toBe(202)
    await all.done()
    return ((await all.answer('GET', 'work', '')).body as { last: Outcome }).last
  }
  const state = async (id = 'games/tale') => (await all.state()).projects.find((it) => it.id === id)!
  expect(await ask({ do: 'connect', address: server })).toEqual({ id: 'games/tale', text: `The game is here, in ${engine}/games/tale.` })
  const mine = join(engine, 'games/tale')
  /** Somebody else changes something and sends it. */
  const theirs = (files: Record<string, string | null>) => { git(other, 'pull', '-q'); commit(other, files); git(other, 'push', '-q', 'origin', 'master') }
  return { engine, server, other, mine, all, ask, state, theirs, shown, installed, tidy }
}
const id = 'games/tale'

test('a game that was connected lies in the working folder, and finds the engine beside itself', async () => {
  const { engine, mine, state, installed } = await house()
  expect(git(engine, 'status', '--porcelain')).toBe('')
  expect(realpathSync(join(mine, '../fukuro'))).toBe(engine)
  expect(installed).toEqual([mine])
  expect(await state()).toMatchObject({ name: 'The Tale', open: false, git: { branch: 'master', changed: [], ahead: 0, behind: 0 } })
})
test('games beside the engine are there as well, and each is there once', async () => {
  const { engine, all } = await house()
  write(join(engine, '..'), { 'pilot/game.yaml': 'id: p\nname: Pilot\n', 'broken/game.yaml': 'id: Not Good\n', 'photos/a.txt': '' })
  const { projects } = await all.state()
  expect(projects.map((it) => it.id)).toEqual(['engine', id, 'beside/broken', 'beside/pilot'])
  expect(projects.find((it) => it.id === 'beside/broken')?.problem).toContain('game.yaml')
})
test('a folder without a repository of its own never works in the one around it', async () => {
  const { engine, all, ask } = await house()
  write(engine, { 'games/loose/game.yaml': 'id: l\nname: Loose\n' })
  expect((await all.state()).projects.find((it) => it.id === 'games/loose')?.git).toBeNull()
  expect(await ask({ do: 'send', id: 'games/loose', message: '' })).toMatchObject({ bad: true })
  expect(git(engine, 'log', '--oneline').split('\n')).toHaveLength(1)
})
test('what was opened last is opened again, unless it is gone', async () => {
  const { engine, mine, ask, shown } = await house()
  expect(chosenGame(engine)).toBeNull()
  await ask({ do: 'open', id })
  expect([shown, chosenGame(engine)]).toEqual([[mine], mine])
  rmSync(mine, { recursive: true })
  expect(chosenGame(engine)).toBeNull()
})
test('a repository that is no game leaves nothing behind, and nothing is written over', async () => {
  const { engine, server, ask } = await house()
  const empty = join(root, 'server/empty.git')
  git(root, 'init', '-q', '--bare', empty)
  expect(await ask({ do: 'connect', address: server })).toMatchObject({ bad: true, text: expect.stringContaining('already') })
  rmSync(join(engine, 'games/tale'), { recursive: true })
  expect(await ask({ do: 'connect', address: empty })).toMatchObject({ bad: true, text: expect.stringContaining('no game.yaml') })
  expect([existsSync(join(engine, 'games/tale')), existsSync(join(engine, 'games/.connecting'))]).toEqual([false, false])
})
test('gets what is new, and leaves alone what was changed here in another file', async () => {
  const { mine, ask, state, theirs } = await house()
  theirs({ 'scenes/inn.yaml': 'new\n' })
  write(mine, { 'scenes/mill.yaml': 'mine\n' })
  expect(await ask({ do: 'get', id })).toMatchObject({ text: '1 new version, 1 file.' })
  expect([read(mine, 'scenes/inn.yaml'), read(mine, 'scenes/mill.yaml')]).toEqual(['new\n', 'mine\n'])
  expect((await state()).git).toMatchObject({ changed: ['scenes/mill.yaml'], ahead: 0, behind: 0 })
  expect(await ask({ do: 'get', id })).toMatchObject({ text: 'You have the newest version.' })
})
test('joins changes in the same file when they are in different places', async () => {
  const { mine, ask, theirs } = await house()
  theirs({ 'scenes/inn.yaml': 'ONE\ntwo\nthree\n' })
  write(mine, { 'scenes/inn.yaml': 'one\ntwo\nTHREE\n' })
  expect((await ask({ do: 'get', id })).bad).toBeUndefined()
  expect(read(mine, 'scenes/inn.yaml')).toBe('ONE\ntwo\nTHREE\n')
})
test('sends everything, new files too, and joins what others did meanwhile', async () => {
  const { mine, other, ask, state, theirs } = await house()
  theirs({ 'scenes/mill.yaml': 'theirs\n' })
  write(mine, { 'scenes/inn.yaml': 'mine\n', 'scenes/a new "one".yaml': 'x\n' })
  expect((await state()).git?.changed).toEqual(['scenes/inn.yaml', 'scenes/a new "one".yaml'])
  expect(await ask({ do: 'send', id, message: 'The inn' })).toMatchObject({ text: 'Sent. 1 new version from others came in and is joined with yours.' })
  git(other, 'pull', '-q')
  expect([read(other, 'scenes/inn.yaml'), read(other, 'scenes/a new "one".yaml'), read(mine, 'scenes/mill.yaml')]).toEqual(['mine\n', 'x\n', 'theirs\n'])
  expect(git(other, 'log', '--format=%s')).toContain('The inn')
  expect(await ask({ do: 'send', id, message: '' })).toMatchObject({ text: 'There is nothing to send.' })
})
test('a message is only ever a message', async () => {
  const { mine, ask } = await house()
  write(mine, { 'scenes/inn.yaml': 'mine\n' })
  await ask({ do: 'send', id, message: '--amend; $(touch hacked)' })
  expect(git(mine, 'log', '-1', '--format=%s')).toBe('--amend; $(touch hacked)')
  expect(existsSync(join(mine, 'hacked'))).toBe(false)
})
test.each(['get', 'send'] as const)('%s with changes in the same place: no file is touched, and mine is safe in a commit', async (what) => {
  const { mine, ask, state, theirs } = await house()
  theirs({ 'scenes/inn.yaml': 'theirs\n' })
  write(mine, { 'scenes/inn.yaml': 'mine\n' })
  expect(await ask({ do: what, id, message: 'M' } as Wish)).toMatchObject({ bad: true, text: expect.stringContaining('choose below') })
  expect(read(mine, 'scenes/inn.yaml')).toBe('mine\n')
  expect((await state()).git).toMatchObject({ conflicts: ['scenes/inn.yaml'], changed: [], ahead: 1, behind: 1, unfinished: false })
})
test('whoever chooses gets what they chose, and the version from before stays', async () => {
  const { mine, ask, state, theirs } = await house()
  theirs({ 'scenes/inn.yaml': 'theirs\n', 'scenes/mill.yaml': 'theirs\n', 'scenes/new.yaml': 'theirs\n', 'scenes/more.yaml': 'more\n' })
  write(mine, { 'scenes/inn.yaml': 'mine\n', 'scenes/mill.yaml': null, 'scenes/new.yaml': 'mine\n' })
  await ask({ do: 'get', id })
  expect((await state()).git?.conflicts.toSorted()).toEqual(['scenes/inn.yaml', 'scenes/mill.yaml', 'scenes/new.yaml'])
  expect(await ask({ do: 'settle', id, choices: { 'scenes/inn.yaml': 'mine' } })).toMatchObject({ bad: true })
  expect((await state()).git).toMatchObject({ unfinished: false, changed: [] })
  const done = await ask({ do: 'settle', id, choices: { 'scenes/inn.yaml': 'mine', 'scenes/mill.yaml': 'mine', 'scenes/new.yaml': 'theirs' } })
  expect(done.bad).toBeUndefined()
  expect([read(mine, 'scenes/inn.yaml'), existsSync(join(mine, 'scenes/mill.yaml')), read(mine, 'scenes/new.yaml'), read(mine, 'scenes/more.yaml')]).toEqual(['mine\n', false, 'theirs\n', 'more\n'])
  const kept = /branch (before-joining\/[\d-]+)/.exec(done.text)![1]!
  expect(git(mine, 'show', `${kept}:scenes/new.yaml`)).toBe('mine')
  expect((await state()).git).toMatchObject({ conflicts: [], behind: 0, changed: [] })
  expect((await ask({ do: 'send', id, message: '' })).text).toBe('Sent.')
})
test('mine can go to a branch of its own instead, and here nothing changes', async () => {
  const { mine, server, ask, theirs, state } = await house()
  theirs({ 'scenes/inn.yaml': 'theirs\n' })
  write(mine, { 'scenes/inn.yaml': 'mine\n' })
  await ask({ do: 'get', id })
  const { text } = await ask({ do: 'aside', id, message: '' })
  const branch = /studio\/[\d-]+/.exec(text)![0]
  expect(git(server, 'show', `${branch}:scenes/inn.yaml`)).toBe('mine')
  expect(git(server, 'show', 'master:scenes/inn.yaml')).toBe('theirs')
  expect((await state()).git?.conflicts).toEqual(['scenes/inn.yaml'])
})
test('a branch that was begun from master is never sent to master', async () => {
  const { mine, server, ask } = await house()
  git(mine, 'switch', '-q', '-c', 'idea', '--track', 'origin/master')
  write(mine, { 'scenes/inn.yaml': 'mine\n' })
  expect((await ask({ do: 'send', id, message: '' })).text).toBe('Sent.')
  expect([git(server, 'show', 'master:scenes/mill.yaml'), git(server, 'show', 'idea:scenes/inn.yaml')]).toEqual(['mill', 'mine'])
  expect(git(server, 'show', 'master:scenes/inn.yaml')).toContain('two')
})
test('a merge that somebody began in the terminal is theirs to end', async () => {
  const { mine, ask, state, theirs } = await house()
  theirs({ 'scenes/inn.yaml': 'theirs\n' })
  commit(mine, { 'scenes/inn.yaml': 'mine\n' })
  git(mine, 'fetch', '-q')
  expect(() => git(mine, 'merge', 'origin/master')).toThrow()
  expect((await state()).git?.unfinished).toBe(true)
  for (const what of ['get', 'send', 'aside'] as const) expect(await ask({ do: what, id, message: '' } as Wish)).toMatchObject({ bad: true, text: expect.stringContaining('not finished') })
  expect(read(mine, 'scenes/inn.yaml')).toContain('<<<<<<<')
})
test('without a name Git is not asked to invent one', async () => {
  const { mine, ask } = await house()
  writeFileSync(join(root, 'gitconfig'), '')
  write(mine, { 'scenes/inn.yaml': 'mine\n' })
  expect(await ask({ do: 'send', id, message: '' })).toMatchObject({ bad: true, text: expect.stringContaining('user.name') })
  expect(git(mine, 'log', '--oneline').split('\n')).toHaveLength(1)
})
test('new packages are fetched, the open game is shown anew, and one that would not start is not', async () => {
  const { mine, ask, theirs, shown, installed } = await house()
  await ask({ do: 'open', id })
  theirs({ 'package.json': '{}\n' })
  await ask({ do: 'get', id })
  expect([installed.at(-1), shown]).toEqual([mine, [mine, mine]])
  theirs({ 'game.yaml': 'id: Not Good\n' })
  expect(await ask({ do: 'get', id })).toMatchObject({ bad: true, text: expect.stringContaining('game.yaml') })
  expect(shown).toHaveLength(2)
})
test('the engine is brought up to date, and changes to it only go to a branch', async () => {
  const { engine, ask } = await house()
  const [server, other] = [join(root, 'server/engine.git'), join(root, 'engine-elsewhere')]
  git(root, 'clone', '-q', '--bare', engine, server)
  git(engine, 'remote', 'add', 'origin', server)
  git(root, 'clone', '-q', server, other)
  commit(other, { 'pnpm-lock.yaml': 'x\n' })
  git(other, 'push', '-q')
  git(engine, 'fetch', '-q')
  expect(await ask({ do: 'get', id: 'engine' })).toMatchObject({ text: '1 new version, 1 file. start again' })
  write(engine, { 'scenes/a.yaml': 'a\n' })
  expect(await ask({ do: 'send', id: 'engine', message: '' })).toMatchObject({ bad: true })
  expect((await ask({ do: 'aside', id: 'engine', message: '' })).text).toContain('studio/')
})
test('one thing after the other', async () => {
  const { all } = await house()
  const [first, second] = await Promise.all([all.answer('POST', '', '{"do":"look"}'), all.answer('POST', '', '{"do":"look"}')])
  expect([first.status, second.status]).toEqual([202, 409])
  await all.done()
})
test.each(['', '{', 'null', '{"do":"run","command":"ls"}', '{"do":"open"}', '{"do":"open","id":7}', '{"do":"settle","id":"engine","choices":{"a":"--ours"}}', '{"do":"connect","address":["x"]}'])('%s is no wish', async (body) => {
  const all = new Projects({ engine: root, open: () => root, house: { show: async () => undefined, renewed: async () => null } }, { busy: null, last: null })
  expect((await all.answer('POST', '', body)).status).toBe(400)
})
test.each(['../x', '/etc', 'games/..', 'games/../..', 'beside/../x'])('%s is no project', async (id) => {
  const { ask } = await house()
  expect(await ask({ do: 'open', id })).toMatchObject({ bad: true, text: 'This project is not there any more.' })
})
test('the link to the engine is made anew, but never in place of something else', () => {
  const engine = join(root, 'fukuro')
  mkdirSync(engine)
  workingFolder(engine)
  expect(workingFolder(engine)).toBe(join(engine, 'games'))
  rmSync(join(engine, 'games/fukuro'))
  write(engine, { 'games/fukuro/mine.txt': 'x' })
  expect(() => workingFolder(engine)).toThrow('Something else')
  expect(read(engine, 'games/fukuro/mine.txt')).toBe('x')
})
test.each([
  ['ada/tale', 'https://github.com/ada/tale.git', 'tale'],
  ['https://github.com/ada/tale', 'https://github.com/ada/tale.git', 'tale'],
  ['https://github.com/ada/tale/tree/master/scenes', 'https://github.com/ada/tale.git', 'tale'],
  ['git@github.com:ada/tale.git', 'git@github.com:ada/tale.git', 'tale'],
  ['ssh://git@home.example:2222/ada/my.tale.git', 'ssh://git@home.example:2222/ada/my.tale.git', 'my.tale'],
  ['https://git.example/ada/tale/', 'https://git.example/ada/tale/', 'tale'],
])('%s is an address', (typed, address, name) => { expect(addressOf(typed)).toEqual({ address, name }) })
test('GitHub is reached in the way that already works for the engine', () => {
  expect(addressOf('ada/tale', 'git@github.com:x/fukuro.git').address).toBe('git@github.com:ada/tale.git')
})
test.each(['', '--upload-pack=touch x', 'ext::sh -c touch% x', 'file:///etc', '/etc', '../x', 'http://a.example/b', 'https://ada:secret@github.com/ada/tale', 'https://a.example/x y', 'git@a.example:-x', '-x@a.example:b', 'https://a.example/..', 'ssh://-oProxyCommand=x/y'])('%s is none', (typed) => {
  expect(() => addressOf(typed)).toThrow()
})
test('passwords do not reach the screen, and what Git says becomes a sentence', () => {
  expect(withoutSecrets('fatal: https://ada:ghp_1@github.com/a/b')).toBe('fatal: https://github.com/a/b')
  expect(explained('git@github.com: Permission denied (publickey).')).toContain('sign-in')
  expect(explained("fatal: unable to access 'https://x/': Could not resolve host: x")).toContain('online')
  expect(explained('remote: error: GH006: Protected branch update failed')).toContain('branch of its own')
})
test('says in words how things stand', () => {
  const git: GitState = { branch: 'master', server: 'x', changed: [], ahead: 0, behind: 0, conflicts: [], unfinished: false }
  expect(standing({ engine: false, git })).toBe('Up to date, nothing to send.')
  expect(standing({ engine: false, git: { ...git, behind: 2, changed: ['a'] } })).toBe('2 new versions to get, 1 file changed here.')
})

test('before sending the game is made ready, and that goes along in the same commit', async () => {
  const { mine, other, ask, tidy } = await house()
  tidy.work = (dir) => write(dir, { '.shiori/vectors/inn': read(dir, 'scenes/inn.yaml') })
  write(mine, { 'scenes/inn.yaml': 'mine\n' })
  expect((await ask({ do: 'send', id, message: 'Inn' })).text).toBe('Sent.')
  expect(tidy.calls).toEqual([['scenes/inn.yaml']])
  git(other, 'pull', '-q')
  expect(read(other, '.shiori/vectors/inn')).toBe('mine\n')
  await ask({ do: 'send', id, message: '' })
  expect(tidy.calls).toHaveLength(1)
})
test('nobody is asked about files that a program makes: they are made anew after joining', async () => {
  const { mine, other, ask, state, theirs, tidy } = await house()
  tidy.work = (dir) => write(dir, { '.shiori/vectors/inn': `of ${read(dir, 'scenes/inn.yaml')}` })
  theirs({ 'scenes/inn.yaml': 'ONE\ntwo\nthree\n', '.shiori/vectors/inn': 'of ONE' })
  write(mine, { 'scenes/inn.yaml': 'one\ntwo\nTHREE\n' })
  expect(await ask({ do: 'send', id, message: '' })).not.toHaveProperty('bad')
  git(other, 'pull', '-q')
  expect(read(other, '.shiori/vectors/inn')).toBe('of ONE\ntwo\nTHREE\n')
  expect((await state()).git).toMatchObject({ ahead: 0, conflicts: [], changed: [] })
})
test('what could not be done is said, once, and the changes are sent all the same', async () => {
  const { mine, server, ask, theirs, tidy } = await house()
  tidy.skipped = ['The search was not brought up to date: Shiori was not found on this computer.']
  theirs({ 'scenes/mill.yaml': 'theirs\n' })
  write(mine, { 'scenes/inn.yaml': 'mine\n' })
  const { text, bad } = await ask({ do: 'send', id, message: '' })
  expect([bad, text.match(/Shiori/g)?.length]).toEqual([undefined, 1])
  expect(git(server, 'show', 'master:scenes/inn.yaml')).toBe('mine')
})
test('the real stamp and a missing or failing search', async () => {
  const dir = join(root, 'game')
  const story = { 'settings.yaml': 'id: settings\n', 'talk.yaml': 'id: dialogue.hello\nstart: hi\nnodes:\n  - id: hi\n    text: Hello.\n' }
  write(dir, { 'game.yaml': 'id: g\nname: G\n', '.shiori/config.toml': 'version = 1\n', 'bin/x': '', ...Object.fromEntries(Object.entries(story).map(([name, text]) => [`stories/inn/${name}`, text])) })
  vi.stubEnv('HOME', join(root, 'nobody'))
  vi.stubEnv('PATH', [join(dir, 'bin'), dirname(process.execPath)].join(':'))
  const files = ['stories/inn/talk.yaml']
  expect(await tidy(dir, false, files)).toEqual(['The search was not brought up to date: Shiori was not found on this computer.'])
  expect(read(dir, 'stories/inn/talk.yaml')).toMatch(/hi~[a-z0-9]{6}/)
  expect(await tidy(dir, false, ['scenes/a.yaml'])).toEqual([])
  writeFileSync(join(dir, 'bin/shiori'), '#!/bin/sh\n[ "$1" = check ] && exit 1\necho "no key" >&2\nexit 3\n', { mode: 0o755 })
  expect(await tidy(dir, false, files)).toEqual(['The search was not brought up to date: no key'])
  writeFileSync(join(dir, 'bin/shiori'), '#!/bin/sh\n[ "$1" = check ] && exit 1\necho x > synced\n', { mode: 0o755 })
  expect(await tidy(dir, false, files)).toEqual([])
  expect(existsSync(join(dir, 'synced'))).toBe(true)
  write(dir, { 'game.yaml': 'id: Not Good\n' })
  expect((await tidy(dir, false, files))[0]).toContain('permanent IDs')
})

type Handler = (req: IncomingMessage, res: ServerResponse) => void
function knock(headers: Record<string, string>, address = '127.0.0.1'): number {
  let handler: Handler = () => undefined
  serveLocally({ middlewares: { use: (_, it) => { handler = it } } }, '/__projects', 100, () => ({ status: 200, body: {} }))
  let status = 0
  handler({ headers: { host: 'localhost:5173', 'x-fukuro': 'studio', ...headers }, socket: { remoteAddress: address }, setEncoding() {}, on() {} } as unknown as IncomingMessage, { writeHead: (it: number) => { status = it }, end() {} } as unknown as ServerResponse)
  return status
}
test('only the page of the Studio itself is heard', () => {
  // 0: let in, and waiting for the body.
  expect(knock({ origin: 'http://localhost:5173', 'sec-fetch-site': 'same-origin' })).toBe(0)
  expect(knock({ origin: 'http://localhost:4180' })).toBe(403)
  expect(knock({ origin: 'https://evil.example' })).toBe(403)
  expect(knock({ origin: 'null' })).toBe(403)
  expect(knock({ 'sec-fetch-site': 'same-site' })).toBe(403)
  expect(knock({ host: 'evil.example:5173', origin: 'http://evil.example:5173' })).toBe(403)
  expect(knock({ 'x-fukuro': '' })).toBe(403)
  expect(knock({}, '192.168.1.7')).toBe(403)
})
test('the tree has the scenes of every game, and leaves out what is no game', async () => {
  const { engine, mine, all, ask } = await house()
  write(join(engine, '..'), { 'pilot/game.yaml': 'id: p\nname: Pilot\nstart: gate\n', 'pilot/scenes/gate.yaml': 'name: The Gate\nstory: harvest\n', 'broken/game.yaml': 'id: Not Good\n' })
  write(engine, { 'games/empty/a.txt': '' })
  write(mine, { 'scenes/notes.txt': 'no scene' })
  const tree = () => all.answer('GET', 'scenes', '').then((it) => it.body as SceneBranch[])
  expect((await tree()).map((it) => [it.id, it.game, it.name, it.open, it.scenes.map((scene) => scene.file)])).toEqual([
    ['engine', 'fukuro', 'Fukuro', true, []],
    [id, 'tale', 'The Tale', false, ['inn', 'mill']],
    ['beside/broken', '', 'broken', false, []],
    ['beside/pilot', 'p', 'Pilot', false, ['gate']],
  ])
  expect((await tree()).at(-1)!.scenes).toEqual([{ file: 'gate', name: 'The Gate', story: 'harvest', fight: false, first: true }])
  expect((await tree())[2]!.problem).toContain('game.yaml')
  await ask({ do: 'open', id })
  expect((await tree()).filter((it) => it.open).map((it) => it.id)).toEqual([id])
})
