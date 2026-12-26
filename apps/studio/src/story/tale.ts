// One story that is being played: walking, talking, fighting, and the journal. Knows nothing about React and nothing about pixels.
import {
  afterFight, beginFight, characterOf, coats, endFight, freeNear, partsNow, partsOfCheck, scenePlaces, sceneWorld, visible, walkTogether,
  type Coat, type Places, type Scene, type Square, type StoryWorld, type Throw, type Walk,
} from '@fukuro/crpg'
import type { ActorView, Cue, Hit, Overlays } from '@fukuro/render'
import { checkKind, facesOf, look, seededDice, sizeOf, SPACE, type BattleMap, type Content } from '@fukuro/rules'
import type { CheckView, Game, JournalEntry, OptionView, Question, Step, Story, StoryEvent, Talk } from '@fukuro/story'
import type { Hint } from '../game/commander.ts'
import { actorOf } from '../game/looks.ts'
import type { Session } from '../game/session.ts'

/** The part of the stage a story needs; tests use a silent one. */
export interface TaleScreen {
  setActors(views: ActorView[]): void
  play(steps: Cue[][]): Promise<void>
  roll(throws: Throw[]): Promise<void>
  skip(): void
  /** Everybody stops where they are. */
  halt(): void
  where(id: string): { x: number; y: number } | null
}
export interface Said { id: number; /** The creature, if it is one. */ who: string | null; name: string; text: string; kind: 'said' | 'mine' | 'roll' | 'aside'; good?: boolean }
export interface News { id: number; kind: 'quest' | 'done' | 'item'; title: string; text: string }
export type Aim =
  | { do: 'talk' | 'attack'; id: string; character: string }
  | { do: 'open'; spot: Scene['spots'][number] }
  | { do: 'walk'; to: Square }
  | { do: 'nothing'; id: string; because: string }
type World = StoryWorld
interface Moment { game: Game<World>; places: Places }
export interface TaleOptions {
  story: Story<World>
  scene: Scene
  /** Entry of the scene → creature. */
  ids: Record<string, string>
  map: BattleMap
  content: Content
  session: Session
  screen: TaleScreen
  /** New lines of a conversation, to be read aloud; none when it is over. */
  tell?: (lines: { id: string; who: string | null; text: string }[]) => void
  /** Whom the player has selected. */
  leader: () => string | null
  changed: () => void
  /** How long a won fight stays on the screen before the story goes on by itself, in milliseconds. Without it somebody calls goOn(). */
  linger?: number
  /** For new dice after a lost fight. */
  random?: () => number
  saved?: SavedTale | undefined
}
export interface SavedTale { story: string; places: Places; fighting: boolean; calm: { story: string; places: Places } | null }
export function readSavedTale(raw: unknown): SavedTale | undefined {
  const it = raw as Partial<SavedTale> | null | undefined
  return it && typeof it.story === 'string' && typeof it.places === 'object' ? { story: it.story, places: it.places!, fighting: it.fighting === true, calm: it.calm ?? null } : undefined
}

export class Tale {
  readonly story: Story<World>
  readonly scene: Scene
  readonly session: Session
  /** The last commit of the story. */
  game: Game<World>
  places: Places
  talk: Talk<World> | null = null
  /** The rules want to know something before they roll. */
  asking: { talk: Talk<World>; question: Question } | null = null
  /** The thing this conversation is about, if it is one. */
  thing: { x: number; y: number } | null = null
  /** What was said in this conversation. */
  lines: Said[] = []
  news: News[] = []
  hit: Hit | null = null
  /** The next click attacks. */
  armed = false
  journalOpen = false
  fighting = false
  /** How the fight ended, until somebody has taken note of it. */
  outcome: 'won' | 'lost' | null = null
  /** Dice fall: nobody can choose right now. */
  busy = false
  complaint: string | null = null
  #o: TaleOptions
  #count = 0
  /** Entries of the log whose dice have fallen. */
  #seen = 0
  #walks: Walk[] | null = null
  #journey = 0
  #shown: string[] = []
  #closed = false
  /** Before what led to this fight. */
  #calm: Moment | null = null
  /** Who shall roll, where the player has said so. */
  #hands = new Map<string, string>()
  #open: { game: Game<World>; keys: Set<string> } | null = null

  constructor(options: TaleOptions) {
    this.#o = options
    const { story, scene, ids, map, session, saved } = options
    this.story = story
    this.scene = scene
    this.session = session
    if (saved) {
      this.game = story.load(saved.story).game
      this.places = saved.places
      this.fighting = saved.fighting && session.real.state.encounter !== null
      if (saved.calm) this.#calm = { game: story.load(saved.calm.story).game, places: saved.calm.places }
    } else {
      this.places = scenePlaces(scene, ids, map)
      this.game = story.start(sceneWorld(scene, { state: session.real.state, ids }), { seed: Math.floor((options.random ?? Math.random)() * 1e9) }).game
    }
    this.#seen = this.game.story.log.at(-1)?.n ?? 0
  }
  /** Shows everybody, and goes on with what the story is in the middle of. */
  async start(): Promise<void> {
    if (this.fighting) return this.#o.changed()
    this.session.put(this.game.world.game)
    this.#show(true)
    this.#o.changed()
    await this.#go()
  }
  close(): void {
    this.#closed = true
    this.#journey++
    this.#o.tell?.([])
    this.#o.screen.halt()
  }

  // ---- who is where ----

  /** The story as it stands on the screen: within a conversation the working copy counts. */
  get now(): Game<World> { return this.talk?.draft ?? this.game }
  /** How the things of the place look by now: whether a door is open. */
  get parts(): Record<string, string> { return partsNow(this.scene, (state) => this.story.value(this.now, state)) }
  /** People walk around, and nobody talks or fights. */
  get roaming(): boolean { return !this.fighting && !this.talk && !this.asking && !this.busy }
  get map(): BattleMap { return this.#o.map }
  get walking(): boolean { return this.#walks !== null }
  #read<T>(read: Parameters<typeof look<T>>[2]): T { return look(this.now.world.game, this.#o.content, read) }
  get people(): string[] { return visible(this.now.world, this.now.story.fates).filter((id) => this.places[id]) }
  #active(): string[] {
    const { party } = this.now.world.game
    return party.filter((m) => m.as !== 'reserve').map((m) => m.creature).filter((id) => this.#read((w) => w.isUp(id)))
  }
  /** Who walks in front and does the talking. */
  get leader(): string | null {
    const active = this.#active()
    const wanted = this.#o.leader()
    return wanted !== null && active.includes(wanted) ? wanted : (active[0] ?? null)
  }
  nameOf(id: string): string { return this.now.world.game.creatures[id]?.name ?? id }
  creatureOf(character: string): string | null {
    const { creatures, game } = this.now.world
    return creatures[character] ?? (game.creatures[character] ? character : null)
  }
  #views(ids: string[]): ActorView[] {
    return this.#read((w) => ids.map((id) => {
      const view = actorOf(w, id, this.places[id]!)
      // Bars over everybody's head belong to fights. Between them only wounds count.
      const { health: _, ...calm } = view
      return (w.creature(id).side === 'bystanders' || view.health === 1) ? calm : view
    }))
  }
  /** Those who only watch a fight. */
  watchers(): ActorView[] {
    if (!this.fighting) return []
    const fighters = this.session.real.state.encounter?.positions ?? {}
    return this.#views(this.people.filter((id) => !fighters[id]))
  }
  /** Gives places to those who came, and lets the others go. */
  #show(atOnce = false): void {
    const { scene, ids, map, screen } = this.#o
    const now = visible(this.now.world, this.now.story.fates)
    for (const id of now) {
      if (this.places[id]) continue
      const entry = scene.creatures.find((c) => ids[c.key] === id)
      const at = entry ? { x: Math.floor(entry.at[0]), y: Math.floor(entry.at[1]) } : (this.places[this.leader ?? ''] ?? { x: 0, y: 0 })
      this.places = { ...this.places, [id]: freeNear(map, at, Object.entries(this.places).filter(([other]) => now.includes(other)).map(([, p]) => p)) }
    }
    const [came, left] = [now.filter((id) => !this.#shown.includes(id)), this.#shown.filter((id) => !now.includes(id))]
    this.#shown = now
    if (atOnce || came.length + left.length === 0) return screen.setActors(this.#views(now))
    screen.setActors(this.#views([...now.filter((id) => !came.includes(id)), ...left.filter((id) => this.now.world.game.creatures[id])]))
    const step: Cue[] = [...left.map((who): Cue => ({ type: 'vanish', who })), ...this.#views(came).map((actor): Cue => ({ type: 'appear', actor }))]
    void screen.play([step])
  }

  // ---- pointing ----

  middleOf(id: string): { x: number; y: number } | null {
    const at = this.places[id]
    if (!at || !this.now.world.game.creatures[id]) return null
    const half = this.#read((w) => SPACE[sizeOf(w, id)]) / 2
    return { x: at.x + half, y: at.y + half }
  }
  /** What stands on a place on the ground. Whoever is on their feet comes before the fallen. */
  hitAt(point: { x: number; y: number }): Hit {
    const [x, y] = [Math.floor(point.x), Math.floor(point.y)]
    const [width, height] = this.scene.size
    const there = this.people.filter((id) => { const m = this.middleOf(id)!; const at = this.places[id]!; const side = (m.x - at.x) * 2; return x >= at.x && y >= at.y && x < at.x + side && y < at.y + side })
    const up = this.#read((w) => there.sort((a, b) => Number(w.isUp(b)) - Number(w.isUp(a))))
    return { point, square: x >= 0 && y >= 0 && x < width && y < height ? { x, y } : null, actor: up[0] ?? null, thing: null }
  }
  /** Places that mean something right now. */
  get spots(): Scene['spots'] {
    const { game } = this
    if (this.#open?.game !== game) this.#open = { game, keys: new Set(this.scene.spots.filter((s) => this.#usable(s.opens)).map((s) => s.key)) }
    const { keys } = this.#open
    return this.scene.spots.filter((s) => keys.has(s.key))
  }
  #usable(opens: string): boolean {
    if (opens.startsWith('dialogue.')) return this.story.talk(this.game, { with: opens }).status !== 'rejected'
    const place = this.story.content.find('place', opens)
    return place !== undefined && this.story.preflight(this.game, { on: 'enter', with: opens }).verdict !== 'forbid'
  }
  spotMiddle({ at }: Scene['spots'][number]): { x: number; y: number } { return { x: Math.floor(at[0]) + 0.5, y: Math.floor(at[1]) + 0.5 } }
  /** What a click there would do. */
  aim(hit: Hit | null): Aim | null {
    if (!hit || !this.roaming) return null
    const { actor, point, square } = hit
    const party = this.game.world.game.party.map((m) => m.creature)
    if (actor && !party.includes(actor) && this.game.world.game.creatures[actor]) {
      const link = this.game.world.game.creatures[actor].link?.to
      // Whoever belongs to somebody leaves the talking to them.
      const id = link && !party.includes(link) ? link : actor
      const character = characterOf(this.game.world, id)
      if (party.includes(link ?? '')) return square ? { do: 'walk', to: square } : null
      const fate = this.game.story.fates[character]?.is
      if (fate) return { do: 'nothing', id: actor, because: fate === 'dead' ? 'dead' : fate }
      if (this.armed) return { do: 'attack', id, character }
      const verdict = this.story.preflight(this.game, { on: 'talk', with: character })
      return verdict.verdict === 'forbid' ? { do: 'nothing', id: actor, because: verdict.because } : { do: 'talk', id, character }
    }
    const spot = point && this.spots.map((s) => ({ s, far: Math.hypot(this.spotMiddle(s).x - point.x, this.spotMiddle(s).y - point.y) })).filter(({ far }) => far < 0.85).sort((a, b) => a.far - b.far)[0]?.s
    if (spot && !this.armed) return { do: 'open', spot }
    return square && !this.armed ? { do: 'walk', to: square } : null
  }
  point(hit: Hit | null): void {
    const key = (h: Hit | null) => JSON.stringify(h && [h.actor, h.square, this.aim(h)?.do])
    const same = key(hit) === key(this.hit)
    this.hit = hit
    if (!same) this.#o.changed()
  }
  aimsAtCorner(): boolean { return false }
  hint(): Hint | null {
    const aim = this.aim(this.hit)
    if (!aim || aim.do === 'walk') return this.armed && this.roaming ? { title: 'Attack whom?', lines: [], sums: [] } : null
    if (aim.do === 'nothing') return { title: this.nameOf(aim.id), lines: [], problem: aim.because, sums: [] }
    if (aim.do === 'open') return { title: aim.spot.name, lines: ['Have a look'], sums: [] }
    return { title: this.nameOf(aim.id), lines: [aim.do === 'talk' ? 'Talk' : 'Attack. There is no way back.'], sums: [] }
  }
  overlays(): Overlays {
    const aim = this.aim(this.hit)
    return {
      active: this.talk ? null : this.leader, marked: aim && 'id' in aim && aim.do !== 'nothing' ? [aim.id] : [],
      squares: { hover: aim?.do === 'walk' && !this.hit?.actor ? [`${aim.to.x},${aim.to.y}`] : [] },
    }
  }
  /** People and places one can turn to, for a pointer without a mouse. From left to right. */
  targets(): string[] {
    return this.people.filter((id) => { const aim = this.aim({ actor: id, point: this.middleOf(id), square: this.places[id]!, thing: null }); return aim?.do === 'talk' || aim?.do === 'attack' })
      .sort((a, b) => this.places[a]!.x - this.places[b]!.x || this.places[a]!.y - this.places[b]!.y)
  }
  arm(on = !this.armed): void {
    this.armed = on && this.roaming
    this.#o.changed()
  }

  // ---- walking ----

  click(hit: Hit | null): Promise<void> {
    const aim = this.aim(hit)
    return aim ? this.turnTo(aim) : Promise.resolve()
  }
  async turnTo(aim: Aim): Promise<void> {
    if (!this.roaming) return
    if (aim.do === 'nothing') return this.#complain(aim.because)
    this.armed = false
    if (aim.do === 'walk') return void (await this.#walk(aim.to, 0))
    if (aim.do === 'open') {
      const { at, opens } = aim.spot
      if (!(await this.#walk({ x: Math.floor(at[0]), y: Math.floor(at[1]) }, 1))) return
      if (opens.startsWith('dialogue.')) return this.#talkWith(opens, this.spotMiddle(aim.spot))
      return this.#report([{ type: 'entered', place: opens }])
    }
    if (!(await this.#walk(this.places[aim.id]!, 1))) return
    if (aim.do === 'talk') return this.#talkWith(aim.character)
    this.#calm = { game: this.game, places: this.places }
    const by = this.leader
    return this.#report([{ type: 'attacked', character: aim.character, ...(by ? { by: characterOf(this.game.world, by) } : {}) }])
  }
  /** Says whether they arrived. Another order in between means they did not. */
  async #walk(goal: Square, within: number): Promise<boolean> {
    this.#stop()
    const { leader } = this
    if (!leader) return false
    const { map, screen, changed } = this.#o
    const active = this.#active()
    // A pet walks along with its master.
    const pets = Object.values(this.game.world.game.creatures).filter((c) => c.link && active.includes(c.link.to) && !active.includes(c.id) && !c.dead).map((c) => c.id)
    const who = [leader, ...active.filter((id) => id !== leader), ...pets].filter((id) => this.places[id])
    const others = this.people.filter((id) => !who.includes(id) && !this.game.world.game.creatures[id]!.dead).map((id) => this.places[id]!)
    const walks = walkTogether(map, who.map((id) => ({ id, at: this.places[id]! })), goal, { others, within })
    if (!walks) return this.#complain('There is no way.'), false
    const journey = ++this.#journey
    this.#walks = walks
    changed()
    const cues = walks.filter((w) => w.way.length > 0).map((w): Cue => ({ type: 'move', who: w.who, to: w.to, through: w.way.slice(0, -1) }))
    if (cues.length > 0) await screen.play([[{ type: 'focus', who: leader }], cues])
    if (this.#closed || journey !== this.#journey) return false
    this.places = { ...this.places, ...Object.fromEntries(walks.map((w) => [w.who, w.to])) }
    this.#walks = null
    changed()
    return true
  }
  /** Everybody stops at the closest square of their way. */
  #stop(): void {
    const walks = this.#walks
    if (!walks) return
    this.#journey++
    this.#walks = null
    const { screen, map } = this.#o
    const places = { ...this.places }
    const taken: Square[] = []
    for (const { who, way } of walks) {
      const at = screen.where(who)
      const far = (s: Square) => (at ? Math.hypot(s.x + 0.5 - at.x, s.y + 0.5 - at.y) : 0)
      const here = [places[who]!, ...way].reduce((a, b) => (far(b) < far(a) ? b : a))
      places[who] = freeNear(map, here, taken)
      taken.push(places[who])
    }
    screen.halt()
    this.places = places
  }

  // ---- talking ----

  async #talkWith(id: string, at?: { x: number; y: number }): Promise<void> {
    const { leader } = this
    if (!leader) return
    this.#sync()
    this.#calm = { game: this.game, places: this.places }
    const step = this.story.talk(this.game, { with: id, by: characterOf(this.game.world, leader) })
    const other = this.creatureOf(id)
    const middle = this.middleOf(leader)
    if (step.status !== 'rejected') void this.#o.screen.play([[...(at || other ? [{ type: 'turn', who: leader, to: at ?? other! } as Cue] : []), ...(other && middle ? [{ type: 'turn', who: other, to: middle } as Cue] : [])]])
    this.lines = []
    this.thing = at ?? null
    this.#hands.clear()
    await this.#take(step)
  }
  /** Who rolls for an option: whom the player wants, otherwise whoever is best at it. */
  rollerOf(option: OptionView): string | undefined {
    if (!option.check?.choices) return undefined
    return this.#hands.get(option.id) ?? this.rollers(option.check)[0]!.roller
  }
  setRoller(option: OptionView, roller: string): void {
    this.#hands.set(option.id, roller)
    this.#o.changed()
  }
  /** Picks an option. */
  async choose(option: OptionView, roller = this.rollerOf(option)): Promise<void> {
    const { talk } = this
    if (!talk || this.busy || this.asking) return
    if (option.state === 'locked') return this.#complain(option.because ?? 'Not possible now')
    const plain = option.id === 'continue' || option.id === 'leave'
    if (!plain) this.#say({ who: this.creatureOf(talk.speaker), name: this.nameOf(this.creatureOf(talk.speaker) ?? talk.speaker), text: option.text, kind: 'mine' })
    await this.#take(this.story.choose(talk, option.id, roller === undefined ? {} : { roller }))
  }
  async answer(choice: string): Promise<void> {
    const { asking } = this
    if (!asking || this.busy) return
    this.asking = null
    await this.#take(this.story.answer(asking.talk, choice))
  }
  /** Walks away in the middle. */
  async leave(): Promise<void> {
    const { talk } = this
    if (!talk || this.busy || this.asking) return
    const way = talk.view.options.find((o) => o.leave && o.state === 'open')
    if (way) return this.choose(way)
    await this.#take(this.story.leave(talk))
  }
  #say(line: Omit<Said, 'id'>): void { this.lines = [...this.lines, { ...line, id: ++this.#count }] }
  async #take(step: Step<World>): Promise<void> {
    const { screen, changed } = this.#o
    if (step.status === 'rejected') return this.#complain(step.because)
    if (step.status === 'question') {
      this.asking = { talk: step.talk, question: step.question }
      return changed()
    }
    // The die falls before anybody knows what came of it.
    const { log } = (step.status === 'talking' ? step.talk.draft : step.commit.game).story
    const rolls = log.filter((e) => e.n > this.#seen && e.type === 'check')
    this.#seen = log.at(-1)?.n ?? this.#seen
    for (const event of rolls) {
      this.busy = true
      changed()
      const one = this.#throwOf(event)
      if (one) {
        await screen.roll([one])
        if (this.#closed) return
        this.#say({ who: one.who, name: this.nameOf(one.who), text: `${one.title}: ${one.natural} ${one.bonus < 0 ? '−' : '+'} ${Math.abs(one.bonus)} = ${one.natural + one.bonus} against ${one.goal}. ${one.word}.`, kind: 'roll', good: one.good })
      }
      this.busy = false
    }
    if (step.status === 'talking') {
      if (step.commit) this.#tell(step.commit.events)
      this.game = step.talk.base
      this.talk = step.talk
      const { lines } = step.talk.view
      this.#o.tell?.(lines.map((line) => ({ id: line.id, who: line.voice ? this.creatureOf(line.voice) : null, text: line.text })))
      for (const line of lines) {
        const id = line.voice ? this.creatureOf(line.voice) : null
        this.#say({ who: id, name: line.voice ? this.story.content.nameOf(line.voice) : '', text: line.text, kind: line.voice === null ? 'aside' : 'said' })
      }
      this.#show()
      return changed()
    }
    this.talk = null
    this.#o.tell?.([])
    this.game = step.commit.game
    this.#tell(step.commit.events)
    this.#settle()
    if (step.status === 'ended') this.lines = []
    await this.#go()
  }
  #throwOf(event: StoryEvent): Throw | null {
    const who = this.creatureOf(String(event['roller']))
    if (!who || typeof event['natural'] !== 'number') return null
    const [natural, bonus, goal, good] = [event['natural'], Number(event['bonus']), Number(event['dc']), event['success'] === true]
    return { who, target: null, kind: 'check', title: this.skillName(String(event['skill'])), natural, bonus, goal, against: 'DC', faces: facesOf({ goal, bonus, one: false, twenty: false }), good, word: good ? 'Success' : 'Failure' }
  }
  skillName(skill: string): string {
    const name = checkKind(this.#o.content, skill)?.name ?? skill
    return name.charAt(0).toUpperCase() + name.slice(1)
  }
  /** The die before it is thrown, one bonus after the other. */
  coatsOf(option: OptionView, roller: string): Coat[] | null {
    const { talk } = this
    const home = this.story.content.option(option.id)?.option.check ?? talk?.extra.find((e) => e.option.id === option.id)?.option.check
    if (!talk || !home || !option.check || option.check.bonus === undefined) return null
    const { total, parts } = partsOfCheck(talk.draft.world, this.#o.content, { skill: home.skill, dc: home.dc, tags: home.tags, roller, against: talk.view.voice })
    return coats(parts, { goal: home.dc, bonus: total, one: false, twenty: false })
  }
  /** Who may roll, the best one first. */
  rollers(check: CheckView): { roller: string; chance?: number; bonus?: number; because?: string }[] {
    if (!check.choices) return [check]
    return [...check.choices].sort((a, b) => ('because' in b ? -1 : (b.chance ?? 0)) - ('because' in a ? -1 : (a.chance ?? 0)))
  }

  // ---- what the story starts ----

  /** What the player has changed by other means, such as who plays whom, belongs to the story too. */
  #sync(): void {
    const { state } = this.session.real
    if (this.fighting || state === this.game.world.game) return
    this.game = { ...this.game, world: { ...this.game.world, game: state } }
  }
  #settle(): void {
    this.session.put(this.game.world.game)
    this.#show()
    this.#o.changed()
  }
  async #report(events: Parameters<Story<World>['report']>[1]['events'], world = this.game.world): Promise<void> {
    const done = this.story.report(this.game, { world, events })
    this.game = done.game
    this.#tell(done.events)
    this.#settle()
    await this.#go()
  }
  async #go(): Promise<void> {
    for (let i = 0; i < 100 && !this.#closed; i++) {
      const on = this.story.resume(this.game)
      if (on) return this.#take(on)
      const { action, game } = this.story.next(this.game)
      this.game = game
      if (!action) {
        this.lines = []
        // Whoever is still hostile does not wait for an invitation.
        const { hostile, fates } = game.story
        const foes = hostile.filter((c) => game.world.here.includes(c) && !fates[c])
        if (foes.length > 0 && this.leader) return this.#fight(foes)
        return this.#o.changed()
      }
      if (action.start.startsWith('dialogue.')) return this.#talkWith(action.start)
      if (action.start === 'fight') {
        const against = [action.with['against'] ?? []].flat().flatMap((id) => this.story.content.members(String(id)))
        return this.#fight([...new Set([...against, ...game.story.hostile])].filter((c) => game.world.here.includes(c) && !game.story.fates[c]))
      }
      const [outcome] = this.story.host.vocabulary.actions[action.start]?.outcomes ?? []
      this.#complain(`The Studio cannot show "${action.start}" yet. The story goes on as if it had ended with "${outcome}".`)
      const done = this.story.report(this.game, { world: this.game.world, events: [{ type: 'action', action: action.start, outcome: outcome ?? 'done' }] })
      this.game = done.game
      this.#tell(done.events)
      this.#settle()
    }
  }
  async #fight(foes: string[]): Promise<void> {
    const { map, content, changed } = this.#o
    const begun = beginFight(this.game.world, foes, this.places, map, content)
    if (!begun.ok) {
      this.#complain(`The fight cannot begin: ${begun.reason}.`)
      return this.#report([{ type: 'action', action: 'fight', outcome: 'won' }])
    }
    this.fighting = true
    this.outcome = null
    this.hit = null
    this.session.put(begun.state, begun.events)
    changed()
    void this.session.start()
  }
  /** After every change of the fight: is it over? */
  follow(): void {
    // Busy also while a score plays its last beat. But only what has really happened decides, never what a score hopes for.
    const { busy } = this.session.snapshot
    const { state } = this.session.real
    if (!this.fighting || this.outcome || busy || !state.encounter || state.encounter.winner === null) return
    this.outcome = state.encounter.winner === 'heroes' ? 'won' : 'lost'
    // Nobody has to confirm a victory. After a defeat there is something to decide.
    if (this.outcome === 'won' && this.#o.linger !== undefined) setTimeout(() => { if (!this.#closed) void this.goOn() }, this.#o.linger)
  }
  /** Whether the story knows what comes after losing. */
  get mayLose(): boolean {
    const { party, creatures } = this.session.real.state
    const to = this.game.story.open?.waiting?.then['lost']
    return to !== undefined && to !== 'end' && party.some((m) => !creatures[m.creature]!.dead)
  }
  /** Goes on after the fight. */
  async goOn(): Promise<void> {
    if (!this.fighting || !this.outcome) return
    const ended = endFight(this.session.real.state, this.places, this.#o.content)
    const { world, events } = afterFight(this.game.world, ended.state, this.#o.content)
    this.places = ended.places
    this.fighting = false
    this.outcome = null
    this.#shown = this.#shown.filter((id) => this.places[id])
    await this.#report(events, world)
  }
  /** The same fight with other dice. */
  async again(): Promise<void> {
    if (!this.fighting) return
    const { game } = this
    const dice = seededDice(Math.floor((this.#o.random ?? Math.random)() * 1e9))
    this.game = { ...game, world: { ...game.world, game: { ...game.world.game, dice } } }
    const { running, hostile } = game.story
    const against = [running?.with['against'] ?? hostile].flat().flatMap((id) => this.story.content.members(String(id)))
    await this.#fight([...new Set([...against, ...hostile])].filter((c) => game.world.here.includes(c) && !game.story.fates[c]))
  }
  /** Back to before the word or the blow that led to this fight. */
  async back(): Promise<void> {
    if (!this.fighting || !this.#calm) return
    this.game = this.#calm.game
    this.places = this.#calm.places
    this.#seen = this.game.story.log.at(-1)?.n ?? 0
    this.fighting = false
    this.outcome = null
    this.lines = []
    this.session.put(this.game.world.game)
    this.#show(true)
    this.#o.changed()
    await this.#go()
  }

  // ---- journal and news ----

  get journal(): JournalEntry[] { return this.story.journal(this.now) }
  showJournal(on = !this.journalOpen): void {
    this.journalOpen = on
    this.#o.changed()
  }
  #tell(events: readonly StoryEvent[]): void {
    const { content } = this.story
    const add = (kind: News['kind'], title: string, text: string) => { this.news = [...this.news, { id: ++this.#count, kind, title, text }].slice(-6) }
    const known = new Set(this.story.journal(this.game).map((e) => e.quest))
    for (const event of events) {
      if (event.type === 'quest' && known.has(String(event['quest']))) add('quest', QUEST_WORDS[String(event['is'])] ?? 'Quest', content.nameOf(String(event['quest'])))
      const objective = event.type === 'objective' && event['is'] === 'done' ? content.objective(String(event['objective'])) : undefined
      if (objective && known.has(objective.quest.id)) add('done', 'Done', objective.objective.text)
      if (event.type === 'gained' || event.type === 'lost') add('item', event.type === 'gained' ? 'You have now' : 'Gone', `${content.nameOf(String(event['item']))}${Number(event['count']) > 1 ? ` × ${event['count']}` : ''}`)
    }
  }
  forget(id: number): void {
    this.news = this.news.filter((n) => n.id !== id)
    this.#o.changed()
  }
  #complain(text: string): void {
    this.complaint = text.charAt(0).toUpperCase() + text.slice(1)
    this.#o.changed()
  }
  calm(): void {
    if (this.complaint === null) return
    this.complaint = null
    this.#o.changed()
  }
  /** Ends the show: the die lies, whoever walks has arrived. */
  skip(): void { this.#o.screen.skip() }

  // ---- saving ----

  /** Of an open conversation, its beginning is saved: it has not happened yet. */
  save(): SavedTale {
    this.#stop()
    if (!this.talk) this.#sync()
    const calm = this.fighting ? this.#calm : null
    return { story: this.story.save(this.game), places: this.places, fighting: this.fighting, calm: calm && { story: this.story.save(calm.game), places: calm.places } }
  }
}
const QUEST_WORDS: Record<string, string> = { active: 'New in the journal', completed: 'Quest completed', failed: 'Quest failed', missed: 'Quest missed' }
