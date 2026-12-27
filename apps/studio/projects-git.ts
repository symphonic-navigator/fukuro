// Git and pnpm for the projects of the Studio. Only fixed calls: nothing that comes from the page is ever an option or a program.
import { spawn } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import type { GitState, Side } from './src/projects.ts'

/** Something to tell the person as it is. */
export class Plain extends Error {}
const MINUTE = 60_000
interface Run { code: number; out: string; err: string }

/** Variables that would lead Git or pnpm to another folder than the one that is meant. */
const ASTRAY = /^(GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR|NAMESPACE|PREFIX)|npm_config_(filter|recursive|dir|workspace_dir))$/i
export type Program = 'git' | 'pnpm' | 'node' | 'shiori'
const NAMES: Record<Program, string> = { git: 'Git', pnpm: 'pnpm', node: 'Node', shiori: 'Shiori' }
/** Shiori writes the vectors of the search. Nobody has to choose between two of them: it makes them anew from the texts. */
const MADE = /^\.shiori\/(vectors|queries)\//
export function run(program: Program, args: string[], cwd: string, limit = MINUTE, more: Record<string, string> = {}): Promise<Run> {
  const env: NodeJS.ProcessEnv = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !ASTRAY.test(name))), LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'true', GIT_MERGE_AUTOEDIT: 'no', ...(program === 'pnpm' ? { CI: 'true' } : {}), ...more }
  const windows = process.platform === 'win32'
  return new Promise((resolve, reject) => {
    // In a session of its own nothing can wait for an answer in the terminal. Windows for passwords and the helpers of Git still work.
    const child = spawn(program, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: !windows, windowsHide: true, shell: windows && program === 'pnpm' })
    let [out, err, late] = ['', '', false]
    const timer = setTimeout(() => {
      late = true
      try { if (windows) child.kill(); else process.kill(-child.pid!, 'SIGTERM') } catch { /* it has just ended */ }
    }, limit)
    child.stdout.setEncoding('utf8').on('data', (text: string) => { out += text })
    child.stderr.setEncoding('utf8').on('data', (text: string) => { err += text })
    child.on('error', (error: NodeJS.ErrnoException) => {
      clearTimeout(timer)
      reject(error.code === 'ENOENT' && existsSync(cwd) ? new Plain(`${NAMES[program]} was not found on this computer.`) : error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (late) reject(new Plain(`${NAMES[program]} took too long and was stopped. Nothing of yours is lost.`))
      else resolve({ code: code ?? 1, out, err })
    })
  })
}
/** Passwords in addresses are not for the screen. */
export const withoutSecrets = (text: string): string => text.replaceAll(/(\w+:\/\/)[^/\s@]+@/g, '$1')
/** What Git says, in words that help. */
export function explained(err: string): string {
  if (/Authentication failed|could not read (Username|Password)|Permission denied \(|terminal prompts disabled|Repository not found|Host key verification failed|Invalid username or token/i.test(err)) return 'The server did not let you in, or there is no such repository. The Studio uses the sign-in that Git has on this computer. Try "git fetch" or "git clone" in a terminal once: if it asks for something there, Git has to learn it first, for example with "gh auth login" or an SSH key.'
  if (/Could not resolve host|Connection (refused|timed out|reset)|Network is unreachable|Failed to connect|Operation timed out/i.test(err)) return 'The server cannot be reached. Are you online?'
  if (/GH006|GH013|protected branch|pre-receive hook declined|403/i.test(err)) return 'The server does not take changes on this branch from you. "Send as a branch of its own" still works if you may write there.'
  const lines = withoutSecrets(err).split('\n').map((line) => line.trim()).filter((line) => line && !/^hint:/.test(line))
  return `Git says: ${lines.slice(-4).join(' ') || 'nothing, but it did not work.'}`
}

/** Gets a game ready to be sent. It may change files. */
type Tidy = (files: readonly string[]) => Promise<void>
export class Repository {
  #dir: string
  constructor(dir: string) { this.#dir = dir }
  /** Null: the folder has none of its own. One that lies around it, such as that of the engine, does not count. */
  static async in(dir: string): Promise<Repository | null> {
    if (!existsSync(join(dir, '.git'))) return null
    const { code, out } = await run('git', ['rev-parse', '--show-toplevel'], dir)
    return code === 0 && realpathSync(out.trim()) === realpathSync(dir) ? new Repository(dir) : null
  }
  #try(args: string[], limit?: number): Promise<Run> { return run('git', args, this.#dir, limit) }
  async #git(args: string[], limit?: number): Promise<string> {
    const { code, out, err } = await this.#try(args, limit)
    if (code !== 0) throw new Plain(explained(err || out))
    return out
  }
  async #value(args: string[]): Promise<string | null> {
    const { code, out } = await this.#try(args)
    return code === 0 && out.trim() ? out.trim() : null
  }
  async #unfinished(): Promise<boolean> {
    for (const name of ['MERGE_HEAD', 'rebase-merge', 'rebase-apply', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']) {
      const path = await this.#value(['rev-parse', '--path-format=absolute', '--git-path', name])
      if (path && existsSync(path)) return true
    }
    return false
  }
  async #branch() {
    const branch = await this.#value(['symbolic-ref', '--quiet', '--short', 'HEAD'])
    const remotes = (await this.#git(['remote'])).split('\n').filter(Boolean)
    const own = branch === null ? null : await this.#value(['config', `branch.${branch}.remote`])
    const remote = own !== null && remotes.includes(own) ? own : remotes.includes('origin') ? 'origin' : (remotes[0] ?? null)
    // Always the branch of the same name: a branch that was begun from "master" must never be pushed there by accident.
    const ref = `refs/remotes/${remote}/${branch}`
    const there = branch !== null && remote !== null && (await this.#value(['rev-parse', '--verify', '--quiet', ref])) !== null
    return { branch, remote, ref: there ? ref : null }
  }
  async #changed(): Promise<string[]> {
    const parts = (await this.#git(['--no-optional-locks', 'status', '--porcelain=v1', '-z', '--untracked-files=all'])).split('\0')
    const files: string[] = []
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!
      if (!part) continue
      files.push(part.slice(3))
      // The old name of a file that was moved stands behind the new one.
      if (/[RC]/.test(part.slice(0, 2))) i++
    }
    return files
  }
  async #distance(ref: string): Promise<{ ahead: number; behind: number }> {
    const [ahead, behind] = (await this.#git(['rev-list', '--left-right', '--count', `HEAD...${ref}`])).trim().split(/\s+/).map(Number)
    return { ahead: ahead ?? 0, behind: behind ?? 0 }
  }
  /** Tries the merge without touching a single file. */
  async #conflicts(ref: string): Promise<string[]> {
    const { code, out, err } = await this.#try(['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', 'HEAD', ref])
    if (code === 0) return []
    if (code !== 1) throw new Plain(/usage:|unknown/.test(err) ? 'This needs Git 2.38 or newer.' : explained(err))
    return [...new Set(out.split('\0').slice(1).filter(Boolean))]
  }
  async #toChoose(ref: string): Promise<string[]> { return (await this.#conflicts(ref)).filter((file) => !MADE.test(file)) }
  /** What would be sent: files without a commit, and those in commits that only this computer has. */
  async #going(): Promise<string[]> {
    const { ref } = await this.#branch()
    const inCommits = ref ? (await this.#git(['diff', '--name-only', '-z', `${ref}...HEAD`])).split('\0').filter(Boolean) : []
    return [...new Set([...(await this.#changed()), ...inCommits])]
  }
  async state(): Promise<GitState> {
    const { branch, remote, ref } = await this.#branch()
    const [address, changed, unfinished] = [remote === null ? null : await this.#value(['remote', 'get-url', remote]), await this.#changed(), await this.#unfinished()]
    const { ahead, behind } = ref ? await this.#distance(ref) : { ahead: 0, behind: 0 }
    const conflicts = ref && ahead > 0 && behind > 0 && !unfinished ? await this.#toChoose(ref).catch(() => []) : []
    return { branch, server: address && withoutSecrets(address), changed, ahead, behind, conflicts, unfinished }
  }
  /** Asks the server. Changes no file. */
  async look(): Promise<void> {
    const { remote } = await this.#branch()
    if (remote !== null) await this.#git(['fetch', remote], 5 * MINUTE)
  }
  async #ready(): Promise<{ branch: string; remote: string }> {
    if (await this.#unfinished()) throw new Plain(`A merge or rebase was begun in ${this.#dir} and is not finished. "git status" there says how to go on, "git merge --abort" takes a merge back.`)
    const { branch, remote } = await this.#branch()
    if (branch === null) throw new Plain(`No branch is checked out in ${this.#dir}. "git switch master" or "git switch main" there helps.`)
    if (remote === null) throw new Plain('This repository is only on this computer. It has no server to talk to.')
    return { branch, remote }
  }
  async #known(): Promise<void> {
    if ((process.env['GIT_AUTHOR_EMAIL'] ?? (await this.#value(['config', 'user.email']))) === null || (process.env['GIT_AUTHOR_NAME'] ?? (await this.#value(['config', 'user.name']))) === null) throw new Plain('Git does not know yet who you are, and writes that into every change. Tell it once in a terminal: git config --global user.name "Your Name", and git config --global user.email "you@example.org".')
  }
  /** Puts everything that is saved here into a commit. From then on Git does not lose it. */
  async #keep(message: string): Promise<boolean> {
    if ((await this.#changed()).length === 0) return false
    await this.#known()
    await this.#git(['add', '--all'])
    await this.#git(['commit', '--quiet', `--message=${message.trim() || 'Changes from the Studio'}`], 5 * MINUTE)
    return true
  }
  /** Joins what the server has, or says who has to choose and leaves everything as it is. */
  async #join(ref: string): Promise<void> {
    const conflicts = await this.#conflicts(ref)
    if (conflicts.some((file) => !MADE.test(file))) throw new Plain('You and somebody else changed the same places. Nothing is lost and nothing was mixed: choose below which version counts.')
    await this.#known()
    if (conflicts.length > 0) return this.#choose(ref, {})
    const { code, out, err } = await this.#try(['merge', JOINED, ref])
    if (code === 0) return
    await this.#try(['merge', '--abort'])
    throw new Plain(explained(err || out))
  }
  /** Gets what is new. Files that are changed here stay; if they are in the way, they go into a commit first. */
  async get(): Promise<{ news: number; files: string[]; kept: boolean }> {
    await this.#ready()
    await this.look()
    const { ref } = await this.#branch()
    if (!ref) throw new Plain('The server does not have this branch, so there is nothing to get.')
    const { ahead, behind } = await this.#distance(ref)
    if (behind === 0) return { news: 0, files: [], kept: false }
    const before = (await this.#git(['rev-parse', 'HEAD'])).trim()
    let kept = false
    const forward = ahead === 0 ? await this.#try(['merge', '--ff-only', ref]) : null
    if (forward?.code !== 0) {
      kept = await this.#keep('Changes from the Studio')
      if (forward && !kept) throw new Plain(explained(forward.err))
      await this.#join(ref)
    }
    return { news: behind, files: await this.#between(before), kept }
  }
  async #between(before: string): Promise<string[]> { return (await this.#git(['diff', '--name-only', '-z', before, 'HEAD'])).split('\0').filter(Boolean) }
  /** Commits, joins what is new, and pushes to the branch of the same name. */
  async send(message: string, tidy: Tidy = async () => undefined): Promise<{ sent: number; news: number; files: string[] }> {
    const { branch, remote } = await this.#ready()
    await this.#tidy(tidy)
    await this.#keep(message)
    const before = (await this.#git(['rev-parse', 'HEAD'])).trim()
    let news = 0
    for (let round = 0; ; round++) {
      await this.look()
      const { ref } = await this.#branch()
      const { ahead, behind } = ref ? await this.#distance(ref) : { ahead: 1, behind: 0 }
      if (ahead === 0) return { sent: 0, news, files: await this.#between(before) }
      if (behind > 0) {
        await this.#join(ref!)
        // What was right for each of the two need not be right for both together.
        await this.#tidy(tidy)
        await this.#keep('Bring the search up to date')
      }
      news += behind
      const { code, err } = await this.#try(['push', '--set-upstream', remote, `HEAD:refs/heads/${branch}`], 10 * MINUTE)
      if (code === 0) return { sent: ahead, news, files: await this.#between(before) }
      // Somebody was faster by a second.
      if (round > 1 || !/non-fast-forward|fetch first/.test(err)) throw new Plain(`${explained(err)} Your changes are safe in a commit on this computer.`)
    }
  }
  /** Pushes everything to a new branch, for somebody else to join. */
  async aside(message: string, tidy: Tidy = async () => undefined): Promise<{ name: string; link: string | null }> {
    const { branch, remote } = await this.#ready()
    await this.#tidy(tidy)
    await this.#keep(message)
    const { ref } = await this.#branch()
    if (ref && (await this.#distance(ref)).ahead === 0) throw new Plain('There is nothing to send.')
    const name = `studio/${stamp()}`
    await this.#git(['push', remote, `HEAD:refs/heads/${name}`], 10 * MINUTE)
    const github = /github\.com[/:]([\w.-]+\/[\w.-]+?)(\.git)?\/?$/.exec((await this.#value(['remote', 'get-url', remote])) ?? '')?.[1]
    return { name, link: github ? `https://github.com/${github}/compare/${encodeURIComponent(branch)}...${name}?expand=1` : null }
  }
  /** Joins with a choice for each file that both have changed. The version from before stays in a branch. */
  async settle(choices: Readonly<Record<string, Side>>): Promise<{ files: string[]; kept: string }> {
    await this.#ready()
    await this.#known()
    await this.#keep('Changes from the Studio')
    const { ref } = await this.#branch()
    const asked = ref ? await this.#toChoose(ref) : []
    if (asked.length === 0) throw new Plain('There is nothing to choose any more.')
    if (asked.some((file) => !Object.hasOwn(choices, file))) throw new Plain('More has changed meanwhile. Please choose once more.')
    const before = (await this.#git(['rev-parse', 'HEAD'])).trim()
    const kept = `before-joining/${stamp()}`
    await this.#git(['branch', kept])
    await this.#choose(ref!, choices)
    return { files: await this.#between(before), kept }
  }
  async #tidy(tidy: Tidy): Promise<void> {
    const files = await this.#going()
    if (files.length > 0) await tidy(files)
  }
  /** Joins file by file. Either all of it works, or everything is as before. */
  async #choose(ref: string, choices: Readonly<Record<string, Side>>): Promise<void> {
    try {
      await this.#try(['merge', '--no-commit', '--no-ff', JOINED, ref])
      const open = new Map<string, Set<string>>()
      for (const line of (await this.#git(['ls-files', '--unmerged', '-z'])).split('\0').filter(Boolean)) {
        const [, stage, file] = /^\S+ \S+ (\d)\t([\s\S]+)$/.exec(line)!
        open.set(file!, (open.get(file!) ?? new Set()).add(stage!))
      }
      if (open.size === 0) throw new Plain('Git joined nothing.')
      for (const [file, stages] of open) {
        const side = Object.hasOwn(choices, file) ? choices[file]! : MADE.test(file) ? 'mine' : null
        if (side === null) throw new Plain(`Nobody chose for ${file}.`)
        // One side may have deleted the file. Then choosing that side means deleting it.
        if (stages.has(side === 'mine' ? '2' : '3')) {
          await this.#git(['checkout', side === 'mine' ? '--ours' : '--theirs', '--', `:(literal)${file}`])
          await this.#git(['add', '--', `:(literal)${file}`])
        } else await this.#git(['rm', '--quiet', '--force', '--', `:(literal)${file}`])
      }
      await this.#git(['commit', '--no-edit', '--quiet'], 5 * MINUTE)
    } catch (error) {
      await this.#try(['merge', '--abort'])
      throw error
    }
  }
}
const JOINED = '--message=Join what others have sent'
const stamp = () => new Date().toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '')
