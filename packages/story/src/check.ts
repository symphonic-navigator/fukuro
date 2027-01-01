// Reads the content and finds what cannot be right, without playing it.
import { overWhom } from './bubbles.ts'
import { pick, type NodeHome, type StoryContent } from './content.ts'
import { faultsOf } from './fill.ts'
import { dialoguesWith, edgesOf, refsFrom, targetOf, touches } from './graph.ts'
import { EVENTS } from './log.ts'
import { closest, keyOf, kindOf, nameOf, PERMANENT, type Json } from './names.ts'
import type { ParamsOf } from './host.ts'
import { INTERACTIONS } from './preflight.ts'
import type { Problem } from './problems.ts'
import { refsOf, refsOfEffect, type Ref } from './refs.ts'
import { anybodyRolls, companionsOf, stepsInWith, tiedLines } from './rolled.ts'
import { EVERYONE, mustStay, OWN, saidBy, type BarkDef, type Condition, type ContributionDef, type Definition, type DialogueDef, type Effect, type Line, type MerchantDef, type NodeDef, type OptionDef, type QuestDef, type StateDef, type StepsIn, type Test } from './schema.ts'
import { allDefinitions, sitesOf, type Where } from './sites.ts'
import { isDeed } from './texts.ts'
import { asksNoticed, queriesOf } from './slice.ts'
import { askedOf, boundsOf, sourcesOf, type Whose } from './steps.ts'

type Path = readonly PropertyKey[]
const LOGGED = ['who', 'player', 'node', 'open', 'locked', 'lines', 'witnesses', 'natural', 'total', 'bonus', 'dc', 'attempt', 'helps', 'rolls', 'have', 'was', 'by', 'cause', 'heard']

export function checkContent(content: StoryContent): Problem[] {
  const problems: Problem[] = []
  const { vocabulary } = content
  const say = (def: { id: string; 'not-built-yet'?: boolean }, path: Path, severity: Problem['severity'], code: string, message: string, fix?: string) => {
    const raw = content.sources.get(def.id)
    const line = raw?.line?.(path)
    problems.push({
      code, message, id: def.id, path: path.join('.'),
      severity: severity === 'error' && def['not-built-yet'] ? 'note' : severity,
      ...(raw?.source === undefined ? {} : { file: raw.source }), ...(line === undefined ? {} : { line }), ...(fix === undefined ? {} : { fix }),
    })
  }
  const unknown = (def: { id: string }, path: Path, what: string, id: string, among: Iterable<string>) => {
    const guess = closest(id, among)
    say(def, path, 'error', `unknown-${what}`, `There is no ${what} "${id}".`, guess ? `Did you mean "${guess}"?` : undefined)
  }
  const definitions = allDefinitions(content)
  const retired = new Set(content.all('dialogue').flatMap((d) => d.retired.map(keyOf)))
  const events: Record<string, { params: ParamsOf }> = { ...EVENTS, ...vocabulary.events }

  // ---- references ----
  const read = new Set<string>()
  const written = new Set<string>()
  function checkRef(def: Definition, ref: Ref, base: Path): void {
    const path = [...base, ...ref.path]
    const inner = (what: 'node' | 'option' | 'objective', found: string | undefined, all: () => string[]) => {
      if (found === undefined) return unknown(def, path, what, ref.id, all())
      if (found !== ref.id) say(def, path, 'warning', 'old-name', `"${ref.id}" is called "${found}" now.`, 'Run "pnpm story stamp".')
    }
    switch (ref.kind) {
      case 'fact': return vocabulary.facts[ref.id] ? undefined : unknown(def, path, 'fact', ref.id, Object.keys(vocabulary.facts))
      case 'event': return events[ref.id] ? undefined : unknown(def, path, 'event', ref.id, Object.keys(events))
      case 'action': return vocabulary.actions[ref.id] ? undefined : unknown(def, path, 'action', ref.id, [...Object.keys(vocabulary.actions), ...content.all('dialogue').map((d) => d.id)])
      case 'effect': return vocabulary.effects[ref.id] ? undefined : unknown(def, path, 'effect', ref.id, Object.keys(vocabulary.effects))
      case 'option': {
        if (retired.has(keyOf(ref.id)) || [...content.hooks.keys()].some((h) => ref.id.startsWith(`${h}:`))) return
        return inner('option', content.option(ref.id)?.option.id, () => content.optionIds())
      }
      case 'node': return inner('node', content.node(ref.id)?.node.id, () => content.nodes().map((n) => n.node.id))
      case 'objective': return inner('objective', content.objective(ref.id)?.objective.id, () => content.objectiveIds())
      default:
        if (!content.has(ref.id)) return unknown(def, path, ref.kind, ref.id, content.ids().filter((id) => kindOf(id) === kindOf(ref.id)))
        ;(ref.writes ? written : read).add(ref.id)
    }
  }
  function checkParams(def: Definition, path: Path, given: Record<string, Json>, params: ParamsOf, extra: readonly string[], complete: boolean): void {
    const names = Object.keys(params).map((p) => p.replace(/\?$/, ''))
    for (const [name, value] of Object.entries(given)) {
      if (![...names, ...extra].includes(name)) {
        unknown(def, [...path, name], 'parameter', name, names)
        continue
      }
      const kind = params[name] ?? params[`${name}?`]
      if ((kind === 'number' && typeof value !== 'number') || (kind === 'flag' && typeof value !== 'boolean') || (kind && ['text', 'character', 'item', 'place', 'dialogue', 'merchant', 'act'].includes(kind) && typeof value !== 'string')) say(def, [...path, name], 'error', 'wrong-parameter', `"${name}" must be a ${kind}, not ${JSON.stringify(value)}.`)
      else if (kind === 'act' && !(String(value) in content.settings.acts)) unknown(def, [...path, name], 'act', String(value), Object.keys(content.settings.acts))
    }
    if (complete) for (const p of Object.keys(params)) if (!p.endsWith('?') && !(p in given)) say(def, path, 'error', 'missing-parameter', `"${p}" is missing.`)
  }

  // ---- texts that speak of the hero ----
  const TEXTS = ['text', 'label', 'journal', 'because', 'forbid', 'hint']
  function checkTexts(def: Definition, value: unknown, path: Path): void {
    if (typeof value === 'object' && value !== null) {
      // What effects carry along belongs to the game.
      for (const [key, inner] of Object.entries(value)) if (key !== 'effects') checkTexts(def, inner, [...path, Array.isArray(value) ? Number(key) : key])
      return
    }
    const key = path.at(-1)
    if (typeof value !== 'string' || typeof key !== 'string') return
    if (key === 'name' && path.length === 1 && value.includes('<')) say(def, path, 'error', 'placeholder-in-name', 'A name is the same for every hero. Nothing is filled in here.')
    if (TEXTS.includes(key)) for (const { code, message } of faultsOf(value, ['dialogue', 'contribution', 'bark'].includes(kindOf(def.id)!))) say(def, path, 'error', code, message)
  }

  // ---- values and owners ----
  function checkOwner(def: Definition, path: Path, state: StateDef, { of, toward }: Whose, where: Where): void {
    if (state.owner === 'pair' ? toward === undefined : toward !== undefined) {
      if (toward === undefined) say(def, path, 'error', 'missing-toward', `${state.id} goes from one to another. It has to be said towards whom.`, 'Add "toward: main", or a character.')
      else say(def, path, 'error', 'needless-of', `${state.id} does not go from one to another.`, 'Leave out "toward:", or write "owner: pair" into the state.')
    }
    if (state.owner === 'world' || state.owner === 'party') {
      if (of !== undefined) say(def, path, 'error', 'needless-of', `${state.id} belongs to the ${state.owner}. There is only one of it.`, 'Leave out "of:".')
      return
    }
    if (of === undefined) say(def, path, 'error', 'missing-of', `${state.id} belongs to a ${state.owner === 'pair' ? 'character' : state.owner}. It has to be said whose is meant.`, `Add "of: ${state.owner === 'player' ? 'player' : state.owner === 'faction' ? 'group.…' : state.owner === 'pair' ? 'character.…' : where === 'talk' ? 'speaker' : where === 'derived' ? 'owner' : 'main'}".`)
  }
  function checkWho(def: Definition, path: Path, of: string | undefined, where: Where): void {
    if ((where !== 'talk' && (of === 'speaker' || of === 'roller')) || (where !== 'derived' && of === 'owner')) say(def, path, 'error', 'nobody', `"${of}" is nobody here.`, where === 'world' ? 'Use "main" or "anyone".' : 'Use "speaker".')
  }
  const fits = (state: StateDef, value: Json): boolean => {
    switch (state.kind) {
      case 'flag': return typeof value === 'boolean'
      case 'number': return typeof value === 'number'
      case 'stage': return state.values?.includes(String(value)) ?? false
      case 'time': return value === null || value === 'now' || typeof value === 'number'
      case 'set': return Array.isArray(value) && value.every((v) => !state.values || state.values.includes(String(v)))
    }
  }
  const possible = (state: StateDef): string => (state.values ? `Possible: ${state.values.join(', ')}.` : `It is a ${state.kind}.`)
  function checkStep(def: Definition, path: Path, state: StateDef, step: string): void {
    if (!state.steps.some((s) => s.id === step)) unknown(def, [...path, 'step'], 'step', step, state.steps.map((s) => s.id))
  }
  function checkTest(def: Definition, path: Path, state: StateDef, test: Test): void {
    const kind = state.when ? 'flag' : state.kind
    for (const value of test.is === undefined ? [] : Array.isArray(test.is) && kind !== 'set' ? test.is : [test.is]) {
      if (!fits({ ...state, kind }, value)) say(def, [...path, 'is'], 'error', 'no-such-value', `${state.id} is never ${JSON.stringify(value)}.`, possible({ ...state, kind }))
    }
    if ((test['at-least'] !== undefined || test['at-most'] !== undefined) && kind !== 'number') say(def, path, 'error', 'no-such-value', `${state.id} is no number.`)
    if (test.includes !== undefined && (kind !== 'set' || (state.values && !state.values.includes(test.includes)))) say(def, [...path, 'includes'], 'error', 'no-such-value', `${state.id} never holds "${test.includes}".`, possible({ ...state, kind }))
    if (kind !== 'flag' && test.is === undefined && test['at-least'] === undefined && test['at-most'] === undefined && test.includes === undefined && test.step === undefined && kind !== 'time') say(def, path, 'error', 'no-such-value', `Say what ${state.id} has to be: is, at-least, at-most, includes or step.`)
    if (test.step !== undefined) checkStep(def, path, state, test.step)
  }
  function checkCondition(def: Definition, c: Condition, path: Path, where: Where): void {
    for (const head of ['all', 'any', 'none', 'count'] as const) {
      const parts = (c as Record<string, unknown>)[head]
      if (Array.isArray(parts)) return parts.forEach((part, i) => checkCondition(def, part as Condition, [...path, head, i], where))
    }
    if ('state' in c) {
      const state = content.find('state', c.state)
      if (!state) return
      checkOwner(def, path, state, c, where)
      checkWho(def, path, c.of, where)
      checkWho(def, path, c.toward, where)
      checkTest(def, path, state, c)
    }
    if ('fact' in c) {
      checkWho(def, path, c.of, where)
      const fact = vocabulary.facts[c.fact]
      for (const value of [c.is ?? [], c.includes ?? []].flat()) if (fact?.values && !fact.values.includes(String(value))) say(def, path, 'error', 'no-such-value', `The fact "${c.fact}" is never "${String(value)}".`, `Possible: ${fact.values.join(', ')}.`)
    }
    if ('since' in c && typeof c.since === 'string') {
      const state = content.find('state', c.since)
      if (state && state.kind !== 'time') say(def, path, 'error', 'no-such-value', `${c.since} is no time.`)
    }
    for (const [q, at] of [...('happened' in c ? [[c, path] as const, ...(c.before ? [[c.before, [...path, 'before']] as const] : [])] : []), ...('since' in c && typeof c.since !== 'string' ? [[c.since, [...path, 'since']] as const] : [])]) {
      const event = events[q.happened]
      if (event && q.with) checkParams(def, [...at, 'with'], q.with, event.params, q.happened in EVENTS ? LOGGED : [], false)
      if (q.happened === 'moved') say(def, at, 'error', 'only-for-players', 'What has moved is remembered for the interface, and only for states that are shown.', 'Ask for the state itself, or for "happened: step".')
      if (q.happened !== 'step') continue
      const [state, step] = [q.with?.['state'], q.with?.['step']]
      if (typeof state !== 'string') say(def, at, 'error', 'missing-parameter', 'Steps belong to a state, and it has to be named.', 'Add "state: state.…" to "with".')
      else if (typeof step === 'string' && content.find('state', state)) checkStep(def, [...at, 'with'], content.get('state', state), step)
    }
    if ('quest' in c && c.outcome !== undefined) {
      const quest = content.find('quest', c.quest)
      if (quest && !pick(quest.outcomes, c.outcome)) unknown(def, [...path, 'outcome'], 'outcome', c.outcome, quest.outcomes.map((o) => o.id))
    }
  }
  function checkDeed(def: Definition, deed: string, path: Path): void {
    if (!(deed in content.settings.deeds)) unknown(def, path, 'deed', deed, Object.keys(content.settings.deeds))
  }
  function checkEffect(def: Definition, e: Effect, path: Path, where: Where): void {
    if ('deed' in e) return checkDeed(def, e.deed, path)
    const id = 'set' in e ? e.set : 'change' in e ? e.change : 'add' in e ? e.add : 'remove' in e ? e.remove : null
    const state = id === null ? undefined : content.find('state', id)
    if (state) {
      const whose = e as Whose
      checkOwner(def, path, state, whose, where)
      checkWho(def, path, whose.of, where)
      checkWho(def, path, whose.toward, where)
      if (state.when) say(def, path, 'error', 'derived-written', `${state.id} is a derived state. It cannot be written.`, 'Change what it is derived from.')
      else if ('set' in e && !fits(state, e.to)) say(def, [...path, 'to'], 'error', 'no-such-value', `${state.id} cannot be ${JSON.stringify(e.to)}.`, possible(state))
      else if ('change' in e && state.kind !== 'number') say(def, path, 'error', 'no-such-value', `${state.id} is no number. Use "set".`)
      else if (('add' in e || 'remove' in e) && (state.kind !== 'set' || (state.values && !state.values.includes(e.value)))) say(def, path, 'error', 'no-such-value', `${state.id} cannot hold "${e.value}".`, possible(state))
    }
    if ('do' in e && 'with' in e) {
      const known = vocabulary.effects[e.do]
      if (known) checkParams(def, [...path, 'with'], e.with, known.params, [], true)
    }
    if ('start' in e) {
      const known = vocabulary.actions[e.start]
      if (known) checkParams(def, [...path, 'with'], e.with, known.params, [], true)
    }
    if ('quest' in e) {
      const quest = content.find('quest', e.quest)
      if (quest && e.outcome !== undefined && !pick(quest.outcomes, e.outcome)) unknown(def, [...path, 'outcome'], 'outcome', e.outcome, quest.outcomes.map((o) => o.id))
      if (quest && e.do === 'reopen' && !quest.reopens) say(def, path, 'error', 'stays-closed', `${quest.id} cannot be opened again.`, 'Add "reopens: true" to the quest.')
    }
  }

  // ---- permanent IDs ----
  const stamps = new Map<string, string>()
  const inner = (def: { id: string }, id: string, path: Path) => {
    if (!PERMANENT.test(id)) return say(def, [...path, 'id'], 'error', 'no-stamp', `"${id}" has no permanent ID yet.`, 'Run "pnpm story stamp".')
    const other = stamps.get(keyOf(id))
    if (other !== undefined) say(def, [...path, 'id'], 'error', 'same-stamp', `"${id}" has the same permanent ID as "${other}".`, 'Take the stamp off the newer one and run "pnpm story stamp".')
    stamps.set(keyOf(id), id)
  }

  // ---- after a roll ----
  const companions = companionsOf(content)
  const told = new Set<string>()
  let unbridged = false
  /** Each line once, also if several rolls lead there. */
  function checkRolled(def: Definition, path: Path, o: OptionDef, { dialogue, contribution }: { dialogue: DialogueDef | null; contribution: ContributionDef | null }): void {
    if (!anybodyRolls(content, o)) return
    // With "leader" anybody of the party may be the one who talks, and then nobody steps in.
    if (content.settings['who-talks'] === 'main' && !unbridged && !isDeed(o, dialogue?.thing ?? false)) {
      // Whom nobody names may be hired.
      const known = [...companions].filter((id) => id !== dialogue?.voice).map((id) => content.find('character', id))
      const silent = (known.length > 0 ? known : [undefined]).filter((it) => [o.check!.skill].flat().some((skill) => stepsInWith(content, it, skill).length === 0))
      if (silent.length > 0) {
        unbridged = true
        say(def, path, 'warning', 'nobody-steps-in', `${silent[0]?.name ?? 'A companion'} may roll for "${o.id}", but nothing tells the player that they step in for the main character.`, 'Add to the settings of the game: steps-in: [{ id: steps-in~aaaaaa, text: "Your companion steps in to help." }]. One line serves for all.')
      }
    }
    const { success, failure, 'critical-success': best, 'critical-failure': worst } = o.check!
    for (const ref of [success, failure, best, worst]) {
      const home = ref === undefined ? null : targetOf(content, dialogue, contribution, ref)
      if (home === null || home === 'end') continue
      for (const { def: teller, path: at, line, by, who } of tiedLines(content, home, companions)) {
        const key = `${teller.id} ${at.join('.')}`
        if (told.has(key)) continue
        told.add(key)
        const whom = who === 'main' ? 'the main character' : who === 'speaker' ? 'whoever talks' : content.nameOf(who)
        say(teller, at, 'warning', 'anybody-rolled', `Anybody of the party may roll for "${o.id}", but "${line}" ${by === 'voice' ? `is said by ${whom}` : `names ${whom}`}.`, `Let the narrator tell it in neutral words${dialogue?.thing ? '' : ', with "voice: narrator"'}. If it is right whoever has rolled, add "whoever-rolled: true" to the line.`)
      }
    }
  }

  function checkStepsIn(def: { id: string }, lines: StepsIn): void {
    lines.forEach((l, i) => {
      inner(def, l.id, ['steps-in', i])
      l.for?.forEach((it, j) => { if (!vocabulary.skills.includes(it) && !vocabulary.kinds?.[it]) unknown(def, ['steps-in', i, 'for', j], 'skill', it, [...vocabulary.skills, ...Object.keys(vocabulary.kinds ?? {})]) })
    })
  }

  // ---- dialogues ----
  function checkOption(def: DialogueDef | ContributionDef, o: OptionDef, path: Path, home: { dialogue: DialogueDef | null; contribution: ContributionDef | null }): void {
    inner(def, o.id, path)
    if ((o.effects.length > 0 || o.deeds?.length || o.check) && !o.summary) say(def, path, 'error', 'no-summary', `"${o.id}" changes something or asks for a roll. It needs a summary.`, 'Add one sentence about what happens.')
    for (const skill of o.check ? [o.check.skill].flat() : []) if (!vocabulary.skills.includes(skill)) unknown(def, [...path, 'check', 'skill'], 'skill', skill, vocabulary.skills)
    checkRolled(def, path, o, home)
    const refs = refsFrom(o)
    if (refs.length === 0) say(def, path, 'error', 'leads-nowhere', `"${o.id}" does not say where it leads.`, 'Add "to: some-node", "to: end" or "leave: true".')
    if (o.check?.notices.length && o.check.help !== 'none' && !definitions.some((d) => sitesOf(d).some((site) => site.is === 'condition' && asksNoticed(site.value, o.id)))) say(def, [...path, 'check', 'notices'], 'warning', 'nobody-minds', `Somebody notices what helps with "${o.id}", but nothing in the story asks for it.`, `Ask with { happened: check, with: { check: ${o.id}, noticed: true } }, or leave "notices" out.`)
    for (const ref of refs) checkTarget(def, ref, path, home)
    if (!o.then) return
    const started = o.effects.findLast((e) => 'start' in e && kindOf(e.start) !== 'dialogue') as { start: string } | undefined
    if (!started) return say(def, [...path, 'then'], 'error', 'nothing-staged', `"${o.id}" waits for an action, but its effects start none.`)
    const { outcomes, otherwise = {} } = vocabulary.actions[started.start] ?? {}
    if (!outcomes) return
    for (const outcome of outcomes) if (!(outcome in o.then) && !(outcome in otherwise)) say(def, [...path, 'then'], 'error', 'missing-outcome', `"${o.id}" does not say what comes after "${outcome}".`, `Add "${outcome}: end" or a node.`)
    for (const outcome of Object.keys(o.then)) if (!outcomes.includes(outcome)) unknown(def, [...path, 'then', outcome], 'outcome', outcome, outcomes)
  }
  function checkTarget(def: Definition, ref: string, path: Path, { dialogue, contribution }: { dialogue: DialogueDef | null; contribution: ContributionDef | null }): void {
    // With a tag, a contribution goes to several dialogues. Its ways on have to exist in all of them.
    const tagged = !dialogue && contribution?.to && 'tag' in contribution.to ? content.all('dialogue').filter((d) => d.nodes.some((node) => touches(contribution, d, { node, dialogue: d, contribution: null }))) : []
    const missing = (tagged.length > 0 ? tagged : [dialogue]).find((d) => targetOf(content, d, contribution, ref) === null)
    if (missing === undefined) return
    if (tagged.length > 1 && tagged.some((d) => targetOf(content, d, contribution, ref) !== null)) return say(def, path, 'error', 'unknown-node', `There is no node "${ref}" in ${missing!.id}, where these options go, too.`, 'Lead to a node of your own, or to the full ID of one, with its stamp.')
    unknown(def, path, 'node', ref, [...(contribution?.nodes ?? []), ...(missing?.nodes ?? [])].flatMap((n) => [nameOf(n.id), n.id]))
  }
  /** `voice`: who says it, null if nobody does. Undefined: not known here. */
  function checkGesture(def: Definition, gesture: Line['gesture'], voice: string | null | undefined, path: Path): void {
    if (gesture === undefined) return
    if (typeof gesture === 'string' && voice === null) say(def, [...path, 'gesture'], 'error', 'gesture-of-nobody', `Nobody says this, so nobody does "${gesture}".`, `Name who does it, such as "gesture: { speaker: ${gesture} }".`)
    for (const [who, movement] of typeof gesture === 'string' ? [[null, gesture]] as const : Object.entries(gesture)) {
      if (who !== null && who !== 'speaker') checkRef(def, { kind: 'character', id: who, path: ['gesture'], writes: false }, path)
      if (vocabulary.gestures && !vocabulary.gestures.includes(movement)) unknown(def, [...path, 'gesture'], 'movement', movement, vocabulary.gestures)
    }
  }
  /** The same for a face. */
  function checkMood(def: Definition, mood: Line['mood'], voice: string | null | undefined, path: Path): void {
    if (mood === undefined) return
    if (typeof mood === 'string' && voice === null) say(def, [...path, 'mood'], 'error', 'mood-of-nobody', `Nobody says this, so nobody looks "${mood}".`, `Name whose face it is, such as "mood: { everyone: ${mood} }".`)
    for (const [who, face] of typeof mood === 'string' ? [[null, mood]] as const : Object.entries(mood)) {
      if (who !== null && who !== 'speaker' && who !== EVERYONE) checkRef(def, { kind: 'character', id: who, path: ['mood'], writes: false }, path)
      if (vocabulary.moods && face !== OWN && !vocabulary.moods.includes(face)) unknown(def, [...path, 'mood'], 'mood', face, [...vocabulary.moods, OWN])
    }
  }
  function checkLines(def: Definition, lines: NodeDef['lines'], path: Path, voice?: string | null): void {
    lines.forEach((l, i) => {
      inner(def, l.id, [...path, 'lines', i])
      if (saidBy(l.voice)) checkRef(def, { kind: 'character', id: l.voice!, path: ['lines', i, 'voice'], writes: false }, path)
      const by = l.voice === undefined ? voice : saidBy(l.voice) ?? null
      checkGesture(def, l.gesture, by, [...path, 'lines', i])
      checkMood(def, l.mood, by, [...path, 'lines', i])
    })
  }
  function checkNode(def: DialogueDef | ContributionDef, node: NodeDef, path: Path, home: { dialogue: DialogueDef | null; contribution: ContributionDef | null }): void {
    inner(def, node.id, path)
    const voice = node.voice === undefined && !home.dialogue ? undefined : saidBy(node.voice, home.dialogue?.voice) ?? null
    checkLines(def, node.lines, path, voice)
    checkGesture(def, node.gesture, voice, path)
    checkMood(def, node.mood, voice, path)
    if (saidBy(node.voice)) checkRef(def, { kind: 'character', id: node.voice!, path: ['voice'], writes: false }, path)
    if (node.to !== undefined) checkTarget(def, node.to, [...path, 'to'], home)
    if (node.to !== undefined && node.options.length > 0) say(def, path, 'error', 'two-ways-on', `"${node.id}" has options and "to". Only one of them can be meant.`)
    if (node.to === undefined && node.options.length === 0 && !content.all('contribution').some((c) => home.dialogue && touches(c, home.dialogue, { node, ...home }))) say(def, path, 'error', 'leads-nowhere', `"${node.id}" has no options and does not say where it leads.`, 'Add "to: some-node" or "to: end".')
    node.options.forEach((o, i) => checkOption(def, o, [...path, 'options', i], home))
  }
  const seenTags = new Set(content.all('dialogue').flatMap((d) => [...d.tags, ...d.nodes.flatMap((n) => n.tags)]))
  const checkDialogue = (d: DialogueDef) => {
    if (d.thing && d.voice !== undefined) say(d, ['thing'], 'error', 'thing-with-voice', `${d.id} is about a thing, but has the voice of a character.`, 'Leave out "thing:", or "voice:". Single lines can have voices.')
    const wish = d['wants-to-talk']
    if (wish && d.voice === undefined) say(d, ['wants-to-talk'], 'error', 'nobody-wants', `${d.id} has no voice, so nobody can want to talk.`, 'Add "voice: character.…".')
    wish?.with.forEach((id, i) => checkRef(d, { kind: 'character', id, path: ['wants-to-talk', 'with', i], writes: false }, []))
    const bubble = d['speech-bubble']
    if (bubble && !bubble.over && d.voice === undefined) say(d, ['speech-bubble'], 'error', 'bubble-over-nobody', `${d.id} has no voice, so its speech bubble is over nobody.`, 'Add "voice: character.…", or say "over: [character.…]".')
    bubble?.over?.forEach((id, i) => checkRef(d, { kind: 'character', id, path: ['speech-bubble', 'over', i], writes: false }, []))
    for (const id of bubble ? overWhom(d) : []) {
      const character = content.find('character', id)
      if (character && !dialoguesWith(content, character).includes(d.id)) say(d, ['speech-bubble'], 'warning', 'bubble-leads-elsewhere', `${id} has a speech bubble for ${d.id}, but talking to them never leads there.`, `Make it the "dialogue" of ${id}, or send the player there with a contribution: "preflight: { on: talk, with: ${id}, redirect: ${d.id} }".`)
    }
    d.hears?.forEach((id, i) => checkRef(d, { kind: kindOf(id) as Ref['kind'], id, path: ['hears', i], writes: false }, []))
    if (d.voice !== undefined) checkRef(d, { kind: 'character', id: d.voice, path: ['voice'], writes: false }, [])
    d.start.forEach((s, i) => checkTarget(d, s.to, ['start', i, 'to'], { dialogue: d, contribution: null }))
    d.nodes.forEach((node, i) => checkNode(d, node, ['nodes', i], { dialogue: d, contribution: null }))
    // Somewhere, every node has to lead out.
    const edges = edgesOf(content, d)
    const out = new Set(edges.filter((e) => e.to === 'end').map((e) => keyOf(e.from.node.id)))
    for (let size = -1; size !== out.size;) {
      size = out.size
      for (const e of edges) if (e.to && e.to !== 'end' && out.has(keyOf(e.to.node.id))) out.add(keyOf(e.from.node.id))
    }
    const broken = (key: string) => edges.some((e) => keyOf(e.from.node.id) === key && e.to === null) || !edges.some((e) => keyOf(e.from.node.id) === key)
    const trapped = d.nodes.filter((n) => !out.has(keyOf(n.id)) && !broken(keyOf(n.id)))
    if (trapped[0]) say(d, ['nodes', d.nodes.indexOf(trapped[0])], 'error', 'no-exit', `Nothing leads out of the conversation from "${trapped[0].id}"${trapped.length > 1 ? ` and ${trapped.length - 1} more` : ''}.`, 'Add an option with "leave: true", or "to: end".')
  }

  // ---- contributions ----
  function checkContribution(c: ContributionDef): void {
    const target: NodeHome | undefined = c.to && 'node' in c.to ? content.node(c.to.node) : undefined
    const home = { dialogue: target?.dialogue ?? null, contribution: c }
    const changes = c.lines.length + c.add.length + c.remove.length + c.lock.length + c.reword.length + c.replace.length + c.hooks.length
    if (c.to && 'node' in c.to && !target) unknown(c, ['to', 'node'], 'node', c.to.node, content.nodes().map((n) => n.node.id))
    if (c.to && 'tag' in c.to && !seenTags.has(c.to.tag)) unknown(c, ['to', 'tag'], 'tag', c.to.tag, seenTags)
    if (changes > 0 && !c.to) say(c, [], 'error', 'missing-to', 'It does not say where its changes go.', 'Add "to: { node: … }" or "to: { tag: … }".')
    checkLines(c, c.lines, [])
    c.add.forEach((o, i) => checkOption(c, o, ['add', i], home))
    c.replace.forEach((r, i) => checkOption(c, r.by, ['replace', i, 'by'], home))
    c.nodes.forEach((n, i) => checkNode(c, n, ['nodes', i], home))
    const touched: [string, Path][] = [...c.remove.map((id, i): [string, Path] => [id, ['remove', i]]), ...(['lock', 'reword', 'replace'] as const).flatMap((what) => c[what].map((x, i): [string, Path] => [x.option, [what, i, 'option']]))]
    for (const [id, path] of touched) {
      checkRef(c, { kind: 'option', id, path: [], writes: true }, path)
      const option = content.option(id)?.option
      if (option && (option.leave || option.protected)) say(c, path, 'error', 'protected', `"${option.id}" is protected. Nothing can change it.`)
      for (const other of content.all('contribution')) {
        if (other.id <= c.id || content.priority(other) !== content.priority(c)) continue
        if ([...other.remove, ...other.lock.map((x) => x.option), ...other.reword.map((x) => x.option), ...other.replace.map((x) => x.option)].some((x) => keyOf(x) === keyOf(id))) say(c, path, 'warning', 'same-priority', `${other.id} changes "${id}" too, with the same priority.`, 'Give one of them a higher priority.')
      }
    }
    const rule = c.preflight
    if (!rule) return
    if (![...INTERACTIONS, ...vocabulary.interactions].includes(rule.on)) unknown(c, ['preflight', 'on'], 'interaction', rule.on, [...INTERACTIONS, ...vocabulary.interactions])
    if ([rule.allow, rule.forbid, rule.redirect, rule.ask, rule.hook].filter((x) => x !== undefined).length !== 1) say(c, ['preflight'], 'error', 'unclear-preflight', 'Exactly one of allow, forbid, redirect, ask and hook is needed.')
    if (rule.ask && !vocabulary.asks?.includes(rule.on)) say(c, ['preflight', 'ask'], 'error', 'cannot-ask', `"${rule.on}" cannot wait for an answer.${vocabulary.asks?.length ? ` These can: ${vocabulary.asks.join(', ')}.` : ''}`, 'Use "redirect" with a dialogue that asks.')
    if (rule.with !== undefined && kindOf(rule.with)) checkRef(c, { kind: kindOf(rule.with) as Ref['kind'], id: rule.with, path: ['with'], writes: false }, ['preflight'])
    if (rule.redirect !== undefined) checkRef(c, { kind: 'dialogue', id: rule.redirect, path: ['redirect'], writes: false }, ['preflight'])
  }

  // ---- quests ----
  for (const r of content.all('reaction')) if (r.again && (r.once || queriesOf(r.when).length === 0)) say(r, ['again'], 'error', 'never-again', r.once ? `${r.id} cannot be "once" and "again".` : `${r.id} shall fire again, but its condition does not ask for anything with "happened".`, 'Take "again" away, or ask for an event.')
  function checkQuest(q: QuestDef): void {
    q['proof-begins-after'].forEach((id, i) => { if (!content.find('playthrough', id)) say(q, ['proof-begins-after', i], 'error', 'unknown-playthrough', `There is no ${id}.`) })
    if (q['part-of'] !== undefined) {
      checkRef(q, { kind: 'quest', id: q['part-of'], path: ['part-of'], writes: false }, [])
      const above: string[] = [q.id]
      for (let up = content.find('quest', q['part-of']); up; up = up['part-of'] === undefined ? undefined : content.find('quest', up['part-of'])) {
        if (above.includes(up.id)) { say(q, ['part-of'], 'error', 'part-of-itself', `${q.id} is a part of itself: ${[...above, up.id].join(' → ')}.`, 'Take "part-of" away from the one that is the main quest.'); break }
        above.push(up.id)
      }
    }
    const stage = (ref: string, path: Path) => { if (!pick(q.stages, ref)) unknown(q, path, 'stage', ref, q.stages.map((s) => nameOf(s.id))) }
    q.stages.forEach((s, i) => {
      inner(q, s.id, ['stages', i])
      s.objectives.forEach((o, j) => {
        inner(q, o.id, ['stages', i, 'objectives', j])
        o.where?.forEach(({ at: id }) => {
          const [kind, path] = [kindOf(id), ['stages', i, 'objectives', j, 'where']]
          // Everything else is the key of something in a scene, and only the game knows those.
          if (kind === 'character' || kind === 'place' || kind === 'dialogue') checkRef(q, { kind, id, path, writes: false }, [])
          else if (kind) say(q, path, 'error', 'no-place', `"${id}" is nowhere: it is no character, place or dialogue.`, 'Name who or what the player has to walk to, or a key of the scene.')
        })
      })
      if (s.objectives.every((o) => o.optional)) say(q, ['stages', i], 'error', 'nothing-required', `The stage "${s.id}" is done before it begins, because all its objectives are optional.`)
      s.then?.forEach((b, j) => {
        if (b.stage !== undefined) stage(b.stage, ['stages', i, 'then', j, 'stage'])
        if (b.outcome !== undefined && !pick(q.outcomes, b.outcome)) unknown(q, ['stages', i, 'then', j, 'outcome'], 'outcome', b.outcome, q.outcomes.map((o) => o.id))
      })
      if (s.then && s.then.every((b) => b.when)) say(q, ['stages', i, 'then'], 'warning', 'no-default', `The stage "${s.id}" goes nowhere if none of its conditions is met.`, 'Let the last one do without "when".')
    })
    q['lock-outs'].forEach((l, i) => {
      inner(q, l.id, ['lock-outs', i])
      if (!l.warned && l.warning === undefined) say(q, ['lock-outs', i], 'warning', 'no-warning', `Nobody tells the player that "${l.id}" can close the quest.`, 'Tell them somewhere, then add "warned: true". Or say with "warning" what the game shall say before a step that does it, or "warning: false" if it shall be a surprise.')
    })
    q.needs.forEach((n, i) => {
      checkRef(q, { kind: 'character', id: n.character, path: ['character'], writes: false }, ['needs', i])
      if (n.otherwise !== undefined) stage(n.otherwise, ['needs', i, 'otherwise'])
      else if (q.main && content.killable(n.character)) say(q, ['needs', i], 'error', 'main-can-end', `This is a main quest, and it ends if ${n.character} dies.`, 'Give it another way with "otherwise: some-stage", or make the character "killable: false".')
    })
  }

  // ---- merchants ----
  function checkMerchant(m: MerchantDef): void {
    if (m.character !== undefined) checkRef(m, { kind: 'character', id: m.character, path: ['character'], writes: false }, [])
    if (m.character === undefined && m.name === undefined) say(m, [], 'error', 'no-name', `${m.id} has neither a name nor a character.`, 'Add "name:" or "character:".')
    const { trade } = content.settings
    const priceOf = (id: string) => m.articles.findLast((a) => a.price !== undefined && content.members(a.of).includes(id))?.price ?? content.find('item', id)?.price
    m.stock.forEach((s, i) => {
      inner(m, s.id, ['stock', i])
      checkRef(m, { kind: 'item', id: s.item, path: ['item'], writes: true }, ['stock', i])
      if (s.as && vocabulary.goods) checkParams(m, ['stock', i, 'as'], s.as, vocabulary.goods, [], false)
      const item = content.find('item', s.item)
      if (!item) return
      if (mustStay(item) && s.count !== 1) say(m, ['stock', i], 'warning', 'story-item-twice', `${s.item} matters for the story, but there is more than one of it to buy.`, 'Add "count: 1".')
      if (s.price === undefined && priceOf(s.item) === undefined) say(m, ['stock', i], 'error', 'no-price', `Nobody says what ${s.item} costs.`, 'Add "price:" here or to the item.')
    })
    m.articles.forEach((a, i) => checkRef(m, { kind: kindOf(a.of) as Ref['kind'], id: a.of, path: ['of'], writes: false }, ['articles', i]))
    // Whoever pays more than they ask can be emptied by buying and selling in turns.
    for (const [ratio, path] of [[m.ratio ?? trade.ratio, ['ratio']], [m.goods ?? trade.goods, ['goods']], ...m.stock.map((s, i) => [s.ratio, ['stock', i, 'ratio']]), ...m.articles.map((a, i) => [a.ratio, ['articles', i, 'ratio']])] as [number | undefined, Path][]) {
      if (ratio !== undefined && ratio > 1) say(m, path, 'warning', 'pays-too-much', `${m.id} pays more than it asks for the same thing. The party can earn without end.`, `Keep "${String(path.at(-1))}" at 1 or below.`)
    }
  }

  function checkBark(b: BarkDef): void {
    b.lines.forEach((l, i) => {
      const voice = l.voice ?? b.voice
      inner(b, l.id, ['lines', i])
      if (voice !== 'speaker' && voice !== 'main') checkRef(b, { kind: 'character', id: voice, path: ['voice'], writes: false }, l.voice === undefined ? [] : ['lines', i])
      checkGesture(b, l.gesture, voice === 'main' ? 'speaker' : voice, ['lines', i])
      if (b.pick === 'first' && !l.when && b.lines.slice(i + 1).some((next) => (next.voice ?? b.voice) === voice)) say(b, ['lines', i], 'warning', 'said-first', `"${l.id}" has no condition, so those after it are never said.`, 'Put it last, or add "pick: in-turn" or "pick: all".')
    })
  }

  // ---- steps ----
  function checkSteps(s: StateDef): void {
    if (s.owner === 'pair' && s.when) say(s, ['when'], 'error', 'pair-derived', `${s.id} goes from one to another. Such a state cannot be derived.`, 'Ask for its parts where they are needed.')
    if (s.steps.length > 0 && (s.kind !== 'number' || s.when)) say(s, ['steps'], 'error', 'steps-need-a-number', `${s.id} is no number, so it has no steps.`, 'Add "kind: number", or use the values of a stage.')
    if (s.starts.length > 0 && s.owner !== 'pair') say(s, ['starts'], 'error', 'starts-need-a-pair', `${s.id} does not go from one to another.`, 'Use "start:".')
    s.starts.forEach((it, i) => {
      for (const field of ['of', 'toward'] as const) if (kindOf(it[field])) checkRef(s, { kind: kindOf(it[field]) as Ref['kind'], id: it[field], path: [field], writes: false }, ['starts', i])
      if (!fits(s, it.is)) say(s, ['starts', i, 'is'], 'error', 'no-such-value', `${s.id} cannot start as ${JSON.stringify(it.is)}.`, possible(s))
    })
    s.steps.forEach((step, i) => {
      if (s.steps.slice(0, i).some((other) => other.id === step.id)) say(s, ['steps', i], 'error', 'same-step', `There are two steps "${step.id}".`)
      if (step.from === step.until) say(s, ['steps', i], 'error', 'step-without-edge', `The step "${step.id}" is reached and left at the same value.`, 'Let "until" lie a little before "from".')
      if (s.range && (step.from < s.range[0] || step.from > s.range[1])) say(s, ['steps', i], 'error', 'step-out-of-reach', `The step "${step.id}" lies outside of the range.`)
    })
  }
  function checkShow(s: StateDef): void {
    const no = (path: Path, message: string, hint: string) => say(s, path, 'error', 'cannot-show', message, hint)
    if ((s.show.length > 0 || s.pretends.length > 0) && (s.kind !== 'number' || s.when)) no(['show'], `${s.id} is no number, so there is nothing to show.`, 'Add "kind: number".')
    if (s.show.length > 0 && s.owner === 'faction') no(['show'], `${s.id} belongs to factions. They have no place where it could be shown.`, 'Use "owner: party", or "owner: pair" for people.')
    s.show.forEach((it, i) => {
      if (s.show.slice(0, i).some((other) => other.at === it.at)) no(['show', i], `${s.id} is shown twice at "${it.at}".`, 'Keep one of them.')
      if ((it.at === 'beside-answers') !== (it.as === 'face') && it.as !== undefined) no(['show', i, 'as'], `"${it.as}" does not go with "${it.at}".`, 'Beside answers there is a face, and only there.')
      if (it.when && it.at !== 'beside-answers') no(['show', i, 'when'], `"when: ${it.when}" only goes with "beside-answers".`, 'Leave it out.')
      if (it.as === 'reaction' && it.at !== 'after-answer' && it.at !== 'page') no(['show', i, 'as'], `"reaction" tells what has just happened. It does not go with "${it.at}".`, 'Use "step" or "number".')
      if (it.as === 'step' && s.steps.length === 0) no(['show', i, 'as'], `${s.id} has no steps to show.`, 'Add "steps:", or use "number".')
    })
    s.pretends.forEach((it, i) => {
      for (const field of ['of', 'toward'] as const) { const id = it[field]; if (id && kindOf(id)) checkRef(s, { kind: kindOf(id) as Ref['kind'], id, path: [field], writes: false }, ['pretends', i]) }
    })
  }
  /** Adds up everything that moves a number. A step beyond that is never reached. */
  function checkReach(): void {
    const asked = definitions.filter((d) => kindOf(d.id) !== 'playthrough').flatMap((def) => sitesOf(def).flatMap((site) => (site.is === 'condition' ? askedOf(site.value).map((it) => ({ def, path: site.path, it })) : [])))
    for (const { def, path, it } of asked) {
      const state = content.find('state', it.state)
      const step = state?.steps.find((s) => s.id === it.step)
      if (!state || !step || state.when) continue
      const [low, high] = boundsOf(state, it, sourcesOf(content, state.id))
      if (step.from > step.until ? high < step.from : low > step.from) say(def, path, 'warning', 'step-out-of-reach', `Nobody can reach the step "${step.id}" of ${state.id}: it is at ${step.from}, and everything together leads to ${step.from > step.until ? high : low}.`, 'Add deeds, or move the step.')
    }
  }

  // ---- everything ----
  checkStepsIn(content.settings, content.settings['steps-in'])
  for (const def of definitions) {
    checkTexts(def, def, [])
    for (const site of sitesOf(def)) {
      if (site.is === 'hook') {
        const hook = content.hooks.get(site.value.hook)
        if (!hook) { unknown(def, site.path, 'hook', site.value.hook, content.hooks.keys()); continue }
        if ((site.at === 'options' ? !['options', 'reached', 'chosen'].includes(hook.at) : hook.at !== site.at)) say(def, site.path, 'error', 'wrong-hook', `The hook "${hook.name}" is made for "${hook.at}".`)
        const params = hook.params.safeParse(site.value.params)
        if (!params.success) for (const issue of params.error.issues) say(def, [...site.path, 'params', ...issue.path], 'error', 'shape', `${hook.name}: ${issue.path.join('.')}: ${issue.message}`)
        continue
      }
      for (const ref of site.is === 'condition' ? refsOf(site.value) : refsOfEffect(site.value)) checkRef(def, ref, site.path)
      if (site.is === 'condition') checkCondition(def, site.value, site.path, site.where)
      else checkEffect(def, site.value, site.path, site.where)
    }
    switch (kindOf(def.id)) {
      case 'dialogue': checkDialogue(def as DialogueDef); break
      case 'contribution': checkContribution(def as ContributionDef); break
      case 'quest': checkQuest(def as QuestDef); break
      case 'bark': checkBark(def as BarkDef); break
      case 'merchant': checkMerchant(def as MerchantDef); break
      case 'state': {
        const s = def as StateDef
        if (s.kind === 'number' && !s.range && !s.when) say(s, [], 'error', 'no-range', `${s.id} is a number without a range.`, 'Add "range: [0, 10]". It keeps the value in bounds and lets the validator finish.')
        if (s.kind === 'stage' && !s.values?.length) say(s, [], 'error', 'no-values', `${s.id} does not say which stages there are.`, 'Add "values: [first, second]".')
        if (s.start !== undefined && !fits(s, s.start)) say(s, ['start'], 'error', 'no-such-value', `${s.id} cannot start as ${JSON.stringify(s.start)}.`, possible(s))
        checkSteps(s)
        checkShow(s)
        if (s.when && inCircle(content, s.id)) say(s, ['when'], 'error', 'circle', `${s.id} is derived from itself.`)
        break
      }
      case 'character': case 'item':
        for (const [i, g] of (def as { groups: string[] }).groups.entries()) checkRef(def, { kind: 'group', id: g, path: ['groups', i], writes: false }, [])
        for (const [id, deeds] of Object.entries('minds' in def ? def.minds : {})) {
          checkRef(def, { kind: 'state', id, path: ['minds', id], writes: true }, [])
          const state = content.find('state', id)
          if (state && (state.kind !== 'number' || state.when || !['pair', 'character'].includes(state.owner))) say(def, ['minds', id], 'error', 'cannot-mind', `${id} is no number of a character, so no deed can move it.`, 'Use a state with "kind: number" and "owner: pair" or "owner: character".')
          for (const deed of Object.keys(deeds)) checkDeed(def, deed, ['minds', id, deed])
        }
        if ('steps-in' in def) checkStepsIn(def, def['steps-in'])
        if ('dialogue' in def && typeof def.dialogue === 'string') checkRef(def, { kind: 'dialogue', id: def.dialogue, path: ['dialogue'], writes: false }, [])
        break
      default:
    }
  }
  for (const hook of content.hooks.values()) {
    for (const id of hook.reads) read.add(id)
    for (const id of hook.writes) written.add(id)
  }
  checkReach()
  for (const s of content.all('state')) {
    if (!read.has(s.id) && s.show.length === 0) say(s, [], 'warning', 'never-read', `Nothing ever asks for ${s.id}.`)
    if (!s.when && !written.has(s.id)) say(s, [], 'warning', 'never-written', `Nothing ever changes ${s.id}.`)
  }
  return problems
}
function inCircle(content: StoryContent, start: string): boolean {
  const seen = new Set<string>()
  const visit = (id: string): boolean => {
    const when = content.find('state', id)?.when
    if (!when) return false
    return refsOf(when).some((r) => {
      if (r.kind !== 'state') return false
      if (r.id === start) return true
      if (seen.has(r.id)) return false
      seen.add(r.id)
      return visit(r.id)
    })
  }
  return visit(start)
}
