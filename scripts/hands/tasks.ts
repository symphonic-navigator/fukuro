// What players want most, played with two hands in the scenes of the engine. How to add one: docs/cookbook/test-the-controls-with-two-hands.md.
import type { Hands } from './model.ts'
import type { Player, Task } from './player.ts'

const LEFT = { x: -1, y: 0 }
const RIGHT = { x: 1, y: 0 }
const UP = { x: 0, y: -1 }
const DOWN = { x: 0, y: 1 }
/** One of the eight places of a wheel. The first is at the top, the others follow clockwise. */
const spoke = (i: number) => ({ x: Math.sin((i * Math.PI) / 4), y: -Math.cos((i * Math.PI) / 4) })
const TALE = 'studio.tale'
const HINT = `document.querySelector('.g-first')`
/** Pushes the stick towards something, whichever way the camera looks. */
async function towards(player: Player, spot: string): Promise<{ x: number; y: number }> {
  return player.ask(`(() => {
    const [to, at, yaw] = [${spot}, ${TALE}.middleOf(${TALE}.leader), studio.stage.camera.yaw]
    const [x, y] = [to.x - at.x, to.y - at.y], far = Math.hypot(x, y) || 1
    return { x: (x * Math.cos(yaw) - y * Math.sin(yaw)) / far, y: (x * Math.sin(yaw) + y * Math.cos(yaw)) / far }
  })()`)
}
/** Presses the cross until the light is on it. */
async function lightOn(player: Player, words: RegExp, way: 'up' | 'down' | 'left' | 'right', most = 14): Promise<void> {
  for (let i = 0; i < most; i++) {
    if (words.test(await player.light())) return
    player.hands.tap(way)
    player.hands.wait(0.05)
  }
  throw new Error(`The light never came to ${words}. ${await player.where()}`)
}
const myTurn = (player: Player) => player.until('a hero acts', 'studio.commander?.actor && !studio.session.snapshot.busy && studio.deeds().a?.words === "Go or strike"', 40)

/** Gives whoever is selected a second set for the hands: the second set is empty, and the third holds the same as the first. */
const SECOND_SET = `(() => {
  const { desk, session } = studio
  const worn = Object.entries(session.snapshot.state.items).filter(([, it]) => it.where.at === 'worn' && it.where.creature === desk.selected && /hand/.test(it.where.slot))
  const hands = Object.fromEntries(worn.map(([item, it]) => [it.where.slot, item]))
  return studio.dress({ type: 'arrange', actor: desk.selected, active: 0, sets: [hands, {}, hands, {}] })
})()`
const SET_IN_USE = 'studio.session.snapshot.state.creatures[studio.desk.selected].sets.active'

/** Opens the gear and marks three things that lie beside each other: down one, and back to the left. What is in a weapon set cannot be marked. */
async function markRow(player: Player): Promise<void> {
  await player.do('Open the gear with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(3)); hands.release('lt'); hands.let('left') }, { often: true })
  await player.until('the page is open', 'studio.desk.page === "gear"')
  await player.do('Go to something in the bag', async (hands) => { for (let i = 0; i < 14 && !(await player.deeds()).x?.words.match(/Mark/); i++) { hands.push('left', i % 4 === 3 ? DOWN : RIGHT); hands.let('left') } }, { often: true })
  await player.do('Mark a row', async (hands) => { await player.says('x', /Mark a row/, true); hands.hold('x'); hands.wait(0.35); for (const way of [DOWN, LEFT]) { hands.push('left', way); hands.let('left') } hands.release('x') })
  await player.until('things are marked', 'studio.desk.pack.picks.length === 3')
}

/** Somebody with a blade in each hand has the turn, between two enemies who stay on their feet. */
async function betweenTwo(player: Player): Promise<void> {
  await player.ask(`(() => {
    const { session } = studio, state = structuredClone(session.snapshot.state), { encounter } = state
    encounter.turns.pell = structuredClone(encounter.turns[studio.commander.actor])
    encounter.current = encounter.order.findIndex((it) => it.creature === 'pell')
    const { x, y, layer } = encounter.positions.pell
    const foes = Object.keys(state.creatures).filter((id) => state.creatures[id].side === 'monsters' && encounter.positions[id])
    foes.slice(0, 2).forEach((id, i) => { encounter.positions[id] = { x: x + (i ? 1 : -1), y, layer }; state.creatures[id].damage = -60 })
    session.put(state)
  })()`)
  await player.until('it is their turn', 'studio.commander.actor === "pell"')
}
/** The light is in the lower row of the bar, at its left end. */
const toTheLeft = async (player: Player) => {
  const slot = () => player.ask<number>('studio.desk.light.slot')
  for (let i = 0; i < 4 && (await slot()) > 11; i++) player.hands.tap('down')
  for (let i = 0; i < 12 && (await slot()) > 0; i++) player.hands.tap('left')
}
/** Switches both blades on. It stays on for the turn. */
async function bothBlades(player: Player): Promise<void> {
  await player.do('To the switch for both blades', async () => { await toTheLeft(player); await lightOn(player, /Two weapons/i, 'right', 12) }, { often: true })
  await player.do('Switch it on', (hands) => hands.tap('a'), { often: true })
  await player.until('both hands strike', `studio.commander.options?.fullAttack.slots.length === 2`)
}
/** Takes the blade at the first place of the bar. */
async function takeBlade(player: Player): Promise<void> {
  await player.do('Take the blade', async (hands) => { if (!(await player.ask('studio.desk.light'))) hands.tap('x'); await toTheLeft(player); await player.says('a', /Use it/); hands.tap('a') }, { often: true })
}

export const TASKS: Task[] = [
  {
    name: 'Walk to somebody and talk', scene: 'dry-cellar-tavern', run: async (player) => {
      const to = await towards(player, `${TALE}.middleOf('odo')`)
      await player.do('Walk there', async (hands) => {
        hands.push('left', to)
        await player.until('somebody to talk to', 'studio.deeds().a?.words === "Talk"')
      }, { often: true })
      await player.do('Talk', (hands) => hands.tap('a'), { often: true })
      await player.until('they talk', `${TALE}.talk`)
      await player.do('Read on', async (hands) => {
        while (await player.ask<boolean>(`${TALE}.busy || Boolean(${TALE}.readOn)`)) (hands.tap('a'), hands.wait(0.4))
      }, { often: true })
      await player.do('Choose the second answer', async (hands) => { hands.tap('down'); await player.says('a', /Say it/); hands.tap('a') }, { often: true })
    },
  },
  {
    name: 'Read a long text to its end, and answer', scene: 'dry-cellar-tavern', run: async (player) => {
      const to = await towards(player, `${TALE}.middleOf('odo')`)
      await player.do('Walk there', async (hands) => {
        hands.push('left', to)
        await player.until('somebody to talk to', 'studio.deeds().a?.words === "Talk"')
      }, { often: true })
      await player.do('Talk', (hands) => hands.tap('a'), { often: true })
      await player.until('they talk', `${TALE}.talk && !${TALE}.busy`)
      // Longer than the window, whatever stands in the story.
      await player.ask(`(() => {
        const { tale } = studio, last = tale.lines.at(-1)
        tale.lines = [...tale.lines, ...Array.from({ length: 8 }, (_, i) => ({ ...last, id: last.id + 1 + i, text: 'It is a long story, and it takes its time. '.repeat(5) }))]
        studio.set({})
      })()`)
      await player.until('there is more to read', `${TALE}.readOn`, 2)
      await player.do('Read on to the end', async (hands) => {
        for (let i = 0; i < 12 && await player.ask<boolean>(`Boolean(${TALE}.readOn)`); i++) (hands.tap('a'), hands.wait(0.4))
      }, { often: true })
      const said = await player.ask<number>(`${TALE}.lines.length`)
      await player.do('Answer', async (hands) => { await player.says('a', /Say it/); hands.tap('a') }, { often: true })
      await player.until('the answer is heard', `${TALE}.lines.length !== ${said}`, 2)
    },
  },
  {
    name: 'Choose what to do when enemies come in sight', scene: 'night-at-the-well', run: async (player) => {
      await player.until('time stands still', `${TALE}.meeting`, 5)
      await player.do('Strike first', async (hands) => { await player.says('x', /Strike first/); hands.tap('x') }, { often: true })
      await player.do('Another hero', async (hands) => { await player.says('rt', /Other hero/); hands.tap('rt') })
      await player.do('Another enemy', async (hands) => { await player.says('rb', /Other enemy/); hands.tap('rb') })
      const [choice, chosen] = [`(${TALE}.plan?.ways.length ?? 0) > 1`, `${TALE}.plan.way.ability.key`]
      await player.do('Somebody who has a choice', async (hands) => { for (let i = 0; i < 4 && !(await player.ask<boolean>(choice)); i++) (hands.tap('rt'), hands.wait(0.3)) })
      const before = await player.ask<string>(chosen)
      await player.do('Another skill', async (hands) => { await player.says('dpad', /Other skill/); hands.tap('right') }, { often: true })
      await player.until('another skill is meant', `${chosen} !== ${JSON.stringify(before)}`, 1)
      await player.do('Not yet', async (hands) => { await player.says('b', /Not yet/); hands.tap('b') })
      await player.do('Strike first after all', (hands) => hands.tap('x'), { often: true })
      await player.do('Begin the fight', async (hands) => { await player.says('a', /Begin the fight/); hands.tap('a') }, { often: true })
      await player.until('it says why', 'studio.overture.now', 1)
      await player.do('Go on at once', async (hands) => { hands.wait(0.4); await player.says('a', /Go on/); hands.tap('a') }, { often: true })
      await player.until('the first one acts', '!studio.overture.now && studio.commander.actor', 5)
    },
  },
  {
    name: 'Choose a charge on the road, then at whom', scene: 'night-at-the-well', run: async (player) => {
      const whom = `(${TALE}.aim(${TALE}.hit)?.do === "attack" ? ${TALE}.hit.actor : null)`
      const spot = `[${TALE}.places[${TALE}.leader].x, ${TALE}.places[${TALE}.leader].y].join()`
      await player.until('time stands still', `${TALE}.meeting`, 5)
      await player.do('Walk on', async (hands) => { await player.says('b', /Walk on/); hands.tap('b') })
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await player.do('Find the charge', async (hands) => { hands.tap('down'); await lightOn(player, /Charge/, 'right') }, { often: true })
      await player.do('Take it', (hands) => hands.tap('a'), { often: true })
      // They are too far away: one of them is shown with the reason, and A does not promise anything.
      await player.until('it says why not', `${TALE}.strike?.blow && /^too far/.test(${TALE}.hint()?.problem ?? "")`)
      if (/Charge/.test((await player.deeds()).a?.words ?? '')) throw new Error('A promises a charge that is too far.')
      // Two of them stand near by now, with their backs to the party.
      await player.ask(`(() => { const t = ${TALE}, w = t.game.world, me = w.places[t.leader], near = (id, x, y) => [id, { ...w.places[id], x: me.x + x, y: me.y + y, layer: me.layer, facing: 90 }]
        const [one, two] = t.targets()
        t.game = { ...t.game, world: { ...w, walks: {}, places: { ...w.places, ...Object.fromEntries([near(one, 4, 0), near(two, 4, -3)]) } } } })()`)
      await player.do('Next one', (hands) => hands.tap('rb'), { often: true })
      await player.until('it means an enemy', `${TALE}.strike?.blow && ${whom} !== null`)
      const [first, before] = [await player.ask<string>(whom), await player.ask<string>(spot)]
      await player.do('Another one', async (hands) => { await player.says('rb', /Next one/); hands.tap('rb') }, { often: true })
      await player.until('it means another one', `${whom} !== null && ${whom} !== ${JSON.stringify(first)}`)
      await player.do('Back to the first, with the stick', async (hands) => { const at = await towards(player, `${TALE}.middleOf(${JSON.stringify(first)})`); hands.push('left', at); hands.wait(0.3); hands.let('left') }, { often: true })
      if ((await player.ask<string>(spot)) !== before) throw new Error('The party has walked away meanwhile.')
      await player.until('it means somebody again', `${whom} !== null`)
      await player.do('Charge', async (hands) => { await player.says('a', /Charge/); hands.tap('a') }, { often: true })
      await player.until('a fight begins', `${TALE}.fighting`, 5)
    },
  },
  // A hint stays as long as what it is about: somebody without a mouse has to get rid of it too.
  {
    name: 'Answer a question about a lock: go back, then the second answer', scene: 'old-watchtower', run: async (player) => {
      const ask = () => player.ask(`(() => { const object = ${TALE}.scene.objects.find((it) => it.key === 'strongroom'); ${TALE}.offer = { object, uses: ['pick', 'smash'] }; studio.set({}) })()`)
      await ask()
      await player.look(0.5)
      await player.do('Leave it', async (hands) => { await player.says('b', /^Leave it$/); hands.tap('b') }, { often: true })
      await player.until('nobody asks any more', `!${TALE}.offer`, 1)
      await ask()
      await player.look(0.5)
      await player.do('Smash it open', async (hands) => { await player.says('x', /^Smash it open$/); hands.tap('x') }, { often: true })
      await player.until('somebody does it', `!${TALE}.offer`, 1)
    },
  },
  {
    name: 'Put a hint away while walking', scene: 'raven-bluff', run: async (player) => {
      await player.until('a hint is there', HINT, 12)
      await player.do('Walk', (hands) => { hands.push('left', UP); hands.wait(0.5) }, { often: true })
      await player.do('Got it', async (hands) => { await player.says('b', /Got it/); hands.tap('b') })
      await player.until('it is gone', `!${HINT}`, 1)
      await player.until('it has been read', 'studio.hintsRead.length === 1', 1)
      if (/Got it/.test((await player.deeds()).b?.words ?? '')) throw new Error('B still speaks of a hint that is gone.')
      await player.do('Go on walking', (hands) => hands.wait(0.5))
    },
  },
  {
    name: 'Put a hint away in a fight, and have no more of them', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.until('a hint is there', HINT, 12)
      await player.do('Into the skills', (hands) => hands.tap('x'))
      await player.do('Out again', async (hands) => { await player.says('b', /Back/); hands.tap('b') })
      await player.until('the hint is still there', HINT, 1)
      await player.do('The weapon sets are where they were', (hands) => { hands.hold('b'); hands.wait(0.3) })
      await player.until('the wheel is open', 'studio.desk.wheel?.kind === "sets"', 1)
      await player.do('Close it', (hands) => hands.release('b'))
      await player.until('the hint is still there', HINT, 1)
      await player.do('Got it', async (hands) => { await player.says('b', /Got it/); hands.tap('b') })
      await player.until('it is gone', `!${HINT}`, 1)
      await player.until('the next one comes', HINT, 12)
      await player.do('No more of them', (hands) => hands.tap('ls', 1))
      await player.until('they are off', `!studio.settings.hints && !${HINT}`, 1)
    },
  },
  {
    name: 'Put away the words at the end of a fight', scene: 'raven-bluff', run: async (player) => {
      await player.do('Walk', (hands) => { hands.push('left', UP); hands.wait(0.3) }, { often: true })
      await player.ask(`(studio.backstage.combat.pop('won', 'Victory', '', 60), studio.refreshPicture(), true)`)
      await player.do('Away with it', async (hands) => { await player.says('b', /Put it away/); hands.tap('b') }, { often: true })
      await player.until('it is gone', 'studio.backstage.combat.banner === null', 1)
    },
  },
  {
    name: 'Point, and walk again with B', scene: 'night-at-the-well', run: async (player) => {
      await player.until('time stands still', `${TALE}.meeting`, 5)
      await player.do('Walk on', async (hands) => { await player.says('b', /Walk on/); hands.tap('b') })
      await player.until('they walk about', `${TALE}.roaming`)
      await player.do('Turn the pointer on', (hands) => { hands.wait(1); hands.tap('ls') }, { calm: true })
      await player.says('left-stick', /Point/)
      // A hint that is there, or whoever was picked, comes first.
      for (let i = 0; i < 4 && (await player.deeds()).b?.words !== 'Move'; i++) await player.do('Put away what is in the way', (hands) => { hands.tap('b'); hands.wait(0.3) }, { calm: true })
      await player.do('Walk again', async (hands) => { await player.says('b', /^Move$/); hands.tap('b') })
      await player.says('left-stick', /Walk/)
    },
  },
  // However a fight ends, the stick walks: nobody has to find out first what it does now.
  ...(['won', 'fled', 'lost'] as const).map((end): Task => ({
    name: `Walk on after a fight that was ${end}, with the pointer turned on before it`, scene: 'night-at-the-well', run: async (player) => {
      await player.until('time stands still', `${TALE}.meeting`, 5)
      await player.do('Walk on', async (hands) => { await player.says('b', /Walk on/); hands.tap('b') })
      await player.until('they walk about', `${TALE}.roaming`)
      await player.do('Turn the pointer on', (hands) => { hands.wait(1); hands.tap('ls') }, { calm: true })
      await player.says('left-stick', /Point/)
      await player.do('Strike', async (hands) => {
        for (let i = 0; i < 8 && !/Attack/.test((await player.deeds()).a?.words ?? ''); i++) (hands.tap('rb'), hands.wait(0.3))
        hands.tap('a')
      }, { calm: true })
      await player.until('they fight', `${TALE}.fighting && studio.commander?.actor && !studio.session.snapshot.busy`, 40)
      // The end of the fight, without having to play all of it.
      await player.ask(`(() => { const { session } = studio, { state } = session.real; session.put({ ...state, encounter: { ...state.encounter, winner: '${end === 'won' ? 'heroes' : 'enemies'}', outcome: '${end}' } }); ${TALE}.follow(); return true })()`)
      await player.ask(end === 'lost' ? `${TALE}.back().then(() => true)` : `${TALE}.goOn().then(() => true)`)
      await player.until('the fight is over', `!${TALE}.fighting`)
      await player.look()
      for (let i = 0; i < 6 && !(await player.ask(`${TALE}.roaming`)); i++) await player.do('Put away what is in the way', (hands) => { hands.wait(0.5); hands.tap('b') }, { calm: true })
      await player.until('they walk about again', `${TALE}.roaming`)
      await player.says('left-stick', /Walk/)
      const from = await player.ask<{ x: number; y: number }>(`${TALE}.middleOf(${TALE}.leader)`)
      await player.do('Walk', (hands) => { hands.push('left', DOWN); hands.wait(1); hands.let('left') }, { often: true })
      const to = await player.ask<{ x: number; y: number }>(`${TALE}.middleOf(${TALE}.leader)`)
      if (Math.hypot(to.x - from.x, to.y - from.y) < 0.5) throw new Error('Nobody has walked.')
    },
  })),
  // The fight once more: by itself as after a boss, or from the small sign on the road.
  ...(['film', 'sign'] as const).map((how): Task => ({
    name: how === 'film' ? 'Skip the film of a fight, read its records, and go on' : 'Look back at a small fight from the road, and put the sign away', scene: 'night-at-the-well', run: async (player) => {
      const win = async () => {
        await player.until('a hero acts', `${TALE}.fighting && studio.commander?.actor && !studio.session.snapshot.busy`, 40)
        await player.ask(`(() => {
          const { session, commander } = studio, { state } = session.real
          const foe = Object.keys(state.creatures).find((id) => state.creatures[id].side === 'monsters' && state.encounter.positions[id])
          session.reel.add({ before: state, after: state, who: commander.actor, events: [{ type: 'damage', source: commander.actor, target: foe, amount: 5, parts: [], critical: false }] })
          session.put({ ...state, encounter: { ...state.encounter, winner: 'heroes', outcome: 'won' } })
          ${TALE}.follow()
          return true
        })()`)
        await player.ask(`(void ${TALE}.goOn(), true)`)
      }
      await player.ask(`(studio.set({ replay: '${how === 'film' ? 'always' : 'game'}', hints: false }), true)`)
      await player.until('time stands still', `${TALE}.meeting`, 5)
      await player.do('Walk on', async (hands) => { await player.says('b', /Walk on/); hands.tap('b') })
      await player.until('they walk about', `${TALE}.roaming`)
      await player.do('Strike', async (hands) => {
        for (let i = 0; i < 8 && !/Attack/.test((await player.deeds()).a?.words ?? ''); i++) (hands.tap('rb'), hands.wait(0.3))
        hands.tap('a')
      }, { calm: true })
      await win()
      if (how === 'film') {
        await player.until('the film runs', `studio.recap.now?.at === 'film'`, 20)
        await player.do('Skip the film', async (hands) => { await player.says('b', /Skip the film/); hands.tap('b') }, { often: true })
      } else {
        for (let i = 0; i < 6 && !(await player.ask('studio.recap.offered')); i++) await player.do('Put away what was left behind', (hands) => { hands.wait(0.5); hands.tap('b') }, { calm: true })
        await player.until('the sign stands there', 'studio.recap.offered', 5)
        await player.do('Look back', async (hands) => { await player.says('y', /Look back/); hands.tap('y') }, { often: true })
      }
      await player.until('the page is open', `studio.recap.now?.at === 'page'`, 5)
      await player.do('Go to another record', (hands) => { hands.wait(0.4); hands.tap('down') }, { often: true })
      await player.do('Look at the table', async (hands) => { await player.says('rb', /Everybody/); hands.tap('rb') })
      await player.until('the table is there', `studio.recap.tab === 'everybody'`, 2)
      await player.do('Go on', async (hands) => { await player.says('y', /go on/i); hands.tap('y') }, { often: true })
      await player.until('the game goes on', `!studio.recap.holds && ${TALE}.roaming`, 10)
      if (how === 'film') return
      // Looking back once is enough, and whoever does not want to at all puts the sign away.
      if (await player.ask('studio.recap.offered')) throw new Error('The sign is back.')
      await player.ask(`(studio.recap.keep({ ...studio.session.reel.fight }, 'asked'), true)`)
      await player.until('the sign of another fight stands there', 'studio.recap.offered', 5)
      await player.do('Away with it', async (hands) => { await player.says('b', /Put it away/); hands.tap('b') }, { often: true })
      await player.until('it is gone', '!studio.recap.offered', 1)
    },
  })),
  // The words of the rules in a text, without a mouse.
  ...[
    { name: 'Have a word of the rules explained in the book of skills', scene: 'dry-cellar-tavern', open: async (player: Player) => {
      await player.do('Another hero', async (hands) => { while (!/dagna/.test(await player.ask<string>(`${TALE}.leader`))) hands.tap('rt') })
      await player.do('Into the skills', (hands) => hands.tap('x'))
      await player.do('Open the book', async (hands) => { await player.says('y', /Change the bar/); hands.tap('y') })
      await player.do('To the book', async (hands) => { await player.says('rb', /To the book/); hands.tap('rb') })
      await player.do('Go to a skill that speaks of a word', async (hands) => { for (let i = 0; i < 30 && !(await player.deeds()).rs?.hold; i++) hands.tap('down') })
    }, still: 'studio.desk.page' },
    { name: 'Have a word of the rules explained on the page with the feats', scene: 'dry-cellar-tavern', open: async (player: Player) => {
      await player.do('Open the gear with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(3)); hands.release('lt'); hands.let('left') })
      await player.do('Turn to the feats', async (hands) => { for (let i = 0; i < 8 && (await player.ask<string>('studio.desk.page')) !== 'feats'; i++) hands.tap('rb') })
      await player.do('Go to one that speaks of a word', async (hands) => { for (let i = 0; i < 30 && !(await player.deeds()).rs?.hold; i++) hands.tap('down') })
    }, still: 'studio.desk.page' },
  ].map(({ name, scene, open, still }): Task => ({
    name, scene, run: async (player) => {
      const card = `document.querySelector('[data-words-card] h4')?.textContent`
      const lit = `document.querySelector('.ui-term[data-word-on]')`
      await open(player)
      await player.says('rs', /Explain words/, true)
      await player.do('Explain the words', (hands) => hands.tap('rs', 0.4))
      await player.until('the first word is explained', `${card} && ${lit}`, 1)
      const first = await player.ask<string>(card)
      const more = await player.ask<boolean>(`new Set([...document.querySelectorAll('[data-ui-window] .ui-term')].filter((it) => it.checkVisibility()).map((it) => it.dataset.term)).size > 1`)
      if (more) {
        await player.do('The next words', async (hands) => { for (const way of ['right', 'down', 'left', 'up', 'down', 'right'] as const) if (await player.ask<string>(card) === first) (hands.tap(way), hands.wait(0.1)) })
        if (await player.ask<string>(card) === first) throw new Error(`The light never left the word "${first}".`)
      }
      if (/Into the card/.test((await player.deeds()).a?.words ?? '')) {
        const outside = await player.ask<string>(card)
        await player.do('Into the card, and one word on', (hands) => { hands.tap('a'); hands.wait(0.1); hands.tap('a') })
        await player.until('the next card is there', `${card} !== ${JSON.stringify(outside)}`, 1)
        await player.do('Back to the card before', async (hands) => { await player.says('b', /Back/); hands.tap('b') })
        await player.until('the card before is there', `${card} === ${JSON.stringify(outside)}`, 1)
        await player.do('Out of the card', (hands) => hands.tap('b'))
      }
      await player.do('Done', async (hands) => { await player.says('b', /Done/); hands.tap('b') })
      await player.until('the card is gone', `!${lit} && !(${card})`, 1)
      if (!(await player.ask<boolean>(`Boolean(${still})`))) throw new Error('The window has gone with the card.')
      await player.do('Close the window', (hands) => hands.tap('b'))
      await player.until('the window is closed', `!(${still})`, 2)
    },
  })),
  {
    name: 'Look around while walking', scene: 'raven-bluff', run: async (player) => {
      await player.do('Walk', (hands) => { hands.push('left', UP); hands.wait(0.5) }, { often: true })
      await player.do('Turn the camera', (hands) => { hands.push('right', RIGHT); hands.wait(0.4); hands.let('right') }, { often: true })
      await player.do('Come closer', (hands) => { hands.push('right', UP); hands.wait(0.4); hands.let('right') }, { often: true })
      await player.do('Go on to the next thing', (hands) => { hands.tap('rb') }, { often: true })
    },
  },
  {
    name: 'Walk round by round, come to a halt, and let time run again', scene: 'raven-bluff', run: async (player) => {
      const rounds = (hands: Player['hands']) => { hands.hold('rt'); hands.wait(0.3); hands.push('left', spoke(2)); hands.release('rt'); hands.let('left') }
      await player.do('Round by round, with the wheel of orders', rounds)
      await player.until('the sign is there', `${TALE}.inRounds && document.querySelector('.g-still')`, 1)
      await player.do('Walk until nothing is left', async (hands) => { hands.push('left', UP); await player.until('the sign says so', `document.querySelector('.g-still[data-pushed][data-halted]')`, 15); hands.let('left') }, { often: true })
      await player.do('End the round', async (hands) => { await player.says('y', /End round/); hands.tap('y') }, { often: true })
      await player.until('there is a way left again', `!document.querySelector('.g-still[data-halted]')`, 1)
      await player.do('Let time run', rounds)
      await player.until('the sign is gone', `!${TALE}.inRounds && !document.querySelector('.g-still')`, 1)
    },
  },
  {
    name: 'Sneak on the way', scene: 'raven-bluff', easier: 'Sneak on the way, with the wheel of orders', run: async (player) => {
      await player.do('Walk', (hands) => { hands.push('left', UP); hands.wait(0.5) }, { often: true })
      await player.says('down', /Sneak/)
      await player.do('Sneak', (hands) => hands.tap('down'), { often: true })
      await player.until('they sneak', `${TALE}.sneaking`)
      await player.do('Walk on', (hands) => { hands.push('left', UP); hands.wait(0.5) }, { often: true })
    },
  },
  {
    name: 'Sneak on the way, with the wheel of orders', scene: 'raven-bluff', run: async (player) => {
      await player.do('Walk', (hands) => { hands.push('left', UP); hands.wait(0.5) }, { often: true })
      await player.do('Sneak', (hands) => { hands.hold('rt'); hands.wait(0.3); hands.push('left', spoke(1)); hands.release('rt') }, { often: true })
      await player.until('they sneak', `${TALE}.sneaking`)
      await player.do('Walk on', (hands) => { hands.push('left', UP); hands.wait(0.5) }, { often: true })
    },
  },
  {
    name: 'Send one hero ahead, then call the others', scene: 'raven-bluff', run: async (player) => {
      const orders = (hands: Player['hands']) => { hands.hold('rt'); hands.wait(0.3); hands.push('left', spoke(3)); hands.release('rt'); hands.let('left') }
      await player.do('Split up', orders, { often: true })
      await player.until('they have split up', `${TALE}.isSplit`)
      await player.do('Another hero', (hands) => hands.tap('rt'), { often: true })
      await player.do('Walk', (hands) => { hands.push('left', UP); hands.wait(0.5); hands.let('left') }, { often: true })
      await player.do('Call the others', orders, { often: true })
      await player.until('they are together', `!${TALE}.isSplit`)
    },
  },
  {
    name: 'Take one hero out of the group', scene: 'raven-bluff', run: async (player) => {
      await player.do('Go alone', (hands) => { hands.hold('left'); hands.wait(0.6); hands.release('left') }, { often: true })
      await player.until('one is alone', `${TALE}.isAlone(${TALE}.leader)`)
      await player.do('Walk', (hands) => { hands.push('left', UP); hands.wait(0.5); hands.let('left') }, { often: true })
    },
  },
  {
    name: 'Look at the bag on the way', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('Walk', (hands) => { hands.push('left', RIGHT); hands.wait(0.2) }, { often: true })
      await player.do('Open the gear with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(3)); hands.release('lt'); hands.let('left') }, { often: true })
      await player.until('the page is open', 'studio.desk.page === "gear"')
      await player.do('Another hero', (hands) => hands.tap('rt'), { often: true })
      await player.do('Another page', (hands) => hands.tap('rb'), { often: true })
      await player.do('Close', async (hands) => { await player.says('b', /Close|Back|Done/); hands.tap('b') }, { often: true })
    },
  },
  {
    name: 'Look at the map', scene: 'dry-cellar-tavern', easier: 'Look at the map, with the wheel', run: async (player) => {
      await player.says('back', /Map/)
      await player.do('Open the map', (hands) => hands.tap('back'), { often: true })
      await player.until('the map is open', `${TALE}.map`)
      await player.do('Go through the places', (hands) => { hands.tap('rt'); hands.tap('rt') }, { often: true })
      await player.do('Close', (hands) => hands.tap('b'), { often: true })
    },
  },
  {
    name: 'Look at the map, with the wheel', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('Open the map', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(0)); hands.release('lt'); hands.let('left') }, { often: true })
      await player.until('the map is open', `${TALE}.map`)
      await player.do('Close', (hands) => hands.tap('b'), { often: true })
    },
  },
  {
    name: 'Set a waypoint, and take it away', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('Open the map', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(0)); hands.release('lt'); hands.let('left') }, { often: true })
      await player.until('the map is open', `${TALE}.map`)
      await player.do('Point somewhere', (hands) => { hands.push('left', RIGHT); hands.wait(0.25); hands.let('left') }, { often: true })
      await player.do('A waypoint', async (hands) => { await player.says('x', /^Waypoint/); hands.tap('x') }, { often: true })
      await player.until('the way there shows', `${TALE}.followedPin`)
      await player.do('Take it away', async (hands) => { await player.says('x', /Remove/); hands.tap('x') })
      await player.until('it is gone', `${TALE}.game.world.pins.length === 0`)
      await player.do('Close', (hands) => hands.tap('b'), { often: true })
    },
  },
  {
    name: 'Read a long quest beside the map', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.ask(`studio.backstage.change([{ quest: 'quest.dry-cellar', do: 'start' }])`)
      // A quest with much to say: its text does not fit below the list.
      await player.ask(`(() => { const it = document.createElement('style'); it.textContent = '.g-quests .g-reading .entry { padding-bottom: 60em }'; document.head.append(it); return true })()`)
      await player.do('Open the map', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(0)); hands.release('lt'); hands.let('left') }, { often: true })
      await player.until('the map is open', `${TALE}.map && !studio.desk.inQuests`)
      await player.until('the way to the quests stands beside them', `document.querySelector('.g-quests .g-way-in')?.checkVisibility()`)
      await player.do('Over to the quests in one go', (hands) => { hands.push('left', LEFT); hands.wait(4); hands.let('left') })
      await player.until('the light is on a quest', `studio.desk.inQuests && document.querySelector('.g-quests [data-pad-on]') && !document.querySelector('.g-quests .g-way-in')?.checkVisibility()`)
      await player.says('right-stick', /Scroll/)
      await player.do('Read on', (hands) => { hands.push('right', DOWN); hands.wait(0.5); hands.let('right') }, { often: true })
      await player.until('the text has moved', `document.querySelector('.g-quests .g-reading').scrollTop > 100`)
    },
  },
  {
    name: 'Follow a quest beside the map', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.ask(`studio.backstage.change([{ quest: 'quest.dry-cellar', do: 'start' }])`)
      await player.do('Open the journal', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(1)); hands.release('lt'); hands.let('left') }, { often: true })
      await player.until('it is open beside the map', `${TALE}.map && studio.desk.inQuests && document.querySelector('.g-quests [data-pad-on]')`)
      const before = await player.ask<boolean>(`${TALE}.following !== null`)
      await player.do('Follow it, or not', async (hands) => { await player.says('a', /[Ff]ollow/); hands.tap('a') })
      await player.until('it has changed', `(${TALE}.following !== null) !== ${before}`)
      await player.do('Over to the map', (hands) => hands.tap('right'))
      await player.until('the stick moves the pointer', '!studio.desk.inQuests && !studio.pad.hud')
      await player.do('And back to the quests', async (hands) => { await player.says('left', /Quests/); hands.tap('left') })
      await player.until('the light is on a quest', `document.querySelector('.g-quests [data-pad-on]')`)
      await player.do('Close', (hands) => hands.tap('b'), { often: true })
    },
  },
  {
    name: 'Walk in another shape', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('To the shapes, with the wheel of orders', (hands) => { hands.hold('rt'); hands.wait(0.3); hands.push('left', spoke(4)); hands.release('rt'); hands.let('left') })
      await player.until('the shapes are there', `studio.desk.wheel?.kind === 'formation'`)
      await player.do('Take the column', (hands) => { hands.push('left', spoke(1)); hands.wait(0.1); hands.tap('a'); hands.let('left') })
      await player.until('they walk like that', `${TALE}.formation === 'column' && !studio.desk.wheel`)
    },
  },
  {
    name: 'From the formation to a hero, and back', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('Open the party', (hands) => hands.tap('up'))
      await player.until('the formation is open', `studio.desk.page === 'formation'`)
      await player.do('To somebody behind', (hands) => hands.tap('down'))
      await player.do('Everything about them', (hands) => hands.tap('a'))
      await player.until('their page is open', `studio.desk.page === 'hero' && studio.desk.trail.length === 1`)
      await player.do('Back', async (hands) => { await player.says('b', /Back: Formation/); hands.tap('b') })
      await player.until('the formation is open again', `studio.desk.page === 'formation'`)
      await player.do('Into the game', async (hands) => { await player.says('b', /Close/); hands.tap('b') })
      await player.until('the book is closed', '!studio.desk.page')
    },
  },
  {
    name: 'Make a shape of your own', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('Open the party', (hands) => hands.tap('up'))
      await player.until('the formation is open', `studio.desk.page === 'formation'`)
      await player.do('To somebody behind', (hands) => hands.tap('down'))
      await player.do('Take them in the hand', async (hands) => { await player.says('x', /Move/); hands.tap('x') })
      await player.do('Two steps back, and let go', async (hands) => { hands.tap('down'); hands.tap('down'); await player.says('x', /Leave/); hands.tap('x') })
      await player.until('it is a shape of their own', `${TALE}.formation === 'own:1'`)
      await player.do('Take somebody, and put them back', async (hands) => { hands.tap('x'); hands.tap('down'); await player.says('b', /Back where/); hands.tap('b') })
      await player.until('the page is still open', `studio.desk.page === 'formation' && !document.querySelector('.g-stands[data-hand]')`)
      await player.do('Close', async (hands) => { await player.says('b', /Close/); hands.tap('b') })
    },
  },
  {
    name: 'Drink two potions out of the bag', scene: 'old-watchtower', run: async (player) => {
      const potions = `Object.values(studio.session.snapshot.state.items).filter((it) => it.id.startsWith('drink-') || it.base === 'item.potion-of-cure-light-wounds').length`
      // Pell brings one. Here is another.
      await player.ask(`(() => {
        const { game } = ${TALE}, { items } = game.world.game
        const one = Object.values(items).find((it) => it.base === 'item.potion-of-cure-light-wounds')
        ${TALE}.game = { ...game, world: { ...game.world, game: { ...game.world.game, items: { ...items, 'drink-2': { ...one, id: 'drink-2' } } } } }
        studio.session.put(${TALE}.game.world.game, [])
      })()`)
      const before = await player.ask<number>(potions)
      await player.do('Open the gear with the cross', (hands) => hands.tap('right'), { often: true })
      await player.until('it is open', `studio.desk.page === 'gear'`)
      await player.do('Go to the potion', () => lightOn(player, /^Potion/, 'down'), { often: true })
      for (const [n, words] of ['Drink it', 'Drink the next one'].entries()) {
        await player.do(words, async (hands) => { await player.says('a', /Drink it/); hands.tap('a') }, { often: true })
        await player.until('it is gone, and the bag is still open', `${potions} === ${before - n - 1} && studio.desk.page === 'gear' && !${TALE}.busy`)
      }
      await player.do('Close', (hands) => hands.tap('b'), { often: true })
    },
  },
  {
    name: 'Drink a potion on the road, with the wheel of orders', scene: 'old-watchtower', run: async (player) => {
      const potions = `Object.values(studio.session.snapshot.state.items).filter((it) => it.base === 'item.potion-of-cure-light-wounds').length`
      const before = await player.ask<number>(potions)
      await player.do('Open the potions with the wheel', (hands) => { hands.hold('rt'); hands.wait(0.3); hands.push('left', spoke(7)); hands.release('rt'); hands.let('left') }, { often: true })
      await player.until('the page is open', `studio.desk.page === 'potions'`)
      await player.do('To the potion that heals', () => lightOn(player, /Cure Light/, 'down'), { often: true })
      await player.do('Drink it', async (hands) => { await player.says('a', /Drink it/); hands.tap('a') }, { often: true })
      await player.until('it is gone, and the page is still open', `${potions} === ${before - 1} && studio.desk.page === 'potions' && !${TALE}.busy`)
      await player.do('Close', (hands) => hands.tap('b'), { often: true })
    },
  },
  {
    name: 'Drink a potion in a fight, with the wheel of heroes', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      const potions = `Object.values(studio.session.snapshot.state.items).filter((it) => it.base === 'item.potion-of-cure-light-wounds').length`
      const before = await player.ask<number>(potions)
      // The same push as on the road.
      await player.do('Open the potions with the wheel', (hands) => { hands.hold('rt'); hands.wait(0.3); hands.push('left', spoke(7)); hands.release('rt'); hands.let('left') }, { often: true })
      await player.until('the page is open', `studio.desk.page === 'potions'`)
      await player.do('To the potion that heals', () => lightOn(player, /Cure Light/, 'down'), { often: true })
      await player.do('Drink it', async (hands) => { await player.says('a', /Drink it/); hands.tap('a') }, { often: true })
      await player.until('it is gone, and so is the page', `${potions} === ${before - 1} && studio.desk.page === null`)
    },
  },
  {
    name: 'From one page straight to another', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('Open the gear with the cross', (hands) => hands.tap('right'), { often: true })
      await player.until('it is open', `studio.desk.page === 'gear'`)
      await player.do('To the map with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(0)); hands.release('lt'); hands.let('left') }, { often: true })
      await player.until('the map is open', `${TALE}.map`)
      await player.do('Close', (hands) => hands.tap('b'), { often: true })
    },
  },
  {
    name: 'Heal somebody on the way', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('Walk', (hands) => { hands.push('left', RIGHT); hands.wait(0.2) }, { often: true })
      await player.do('To the cleric', async (hands) => { while (!/dagna/.test(await player.ask<string>(`${TALE}.leader`))) hands.tap('rt') }, { often: true })
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await player.do('Find the spell', async () => { await lightOn(player, /Cure|Bless|Guidance/, 'right') }, { often: true })
      await player.do('Take it', async (hands) => { await player.says('a', /Use it|Open the group/); hands.tap('a') }, { often: true })
    },
  },
  {
    name: 'Switch a little blessing on for everybody, and off for one', scene: 'dry-cellar-tavern', run: async (player) => {
      const on = `(${TALE}.ready.plan['action.guidance']?.on ?? [])`
      await player.do('Walk', (hands) => { hands.push('left', RIGHT); hands.wait(0.2); hands.let('left') }, { often: true })
      await player.do('To the cleric', async (hands) => { while (!/dagna/.test(await player.ask<string>(`${TALE}.leader`))) hands.tap('rt') }, { often: true })
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await player.do('Find the little blessings', async (hands) => { hands.tap('down'); await lightOn(player, /Little blessings/i, 'right') }, { often: true })
      await player.do('Take all of them', async (hands) => { await player.says('a', /Use it|Open the group/); hands.tap('a'); hands.wait(0.1); if (!(await player.ask(`${TALE}.aims`))) { await player.says('a', /Use it/); hands.tap('a') } })
      await player.do('For everybody, with the button that looks chosen', async (hands) => { await player.says('a', /For everybody/); hands.tap('a') })
      await player.until('it is on for everybody', `${on}.includes('*') && !${TALE}.aims`)
      await player.do('Take them once more', async (hands) => {
        if (!/Use it|Open the group/.test((await player.deeds()).a?.words ?? '')) hands.tap('x')
        if (!/Little blessings/i.test(await player.light())) { hands.tap('down'); await lightOn(player, /Little blessings/i, 'right') }
        hands.tap('a'); hands.wait(0.1)
        if (!(await player.ask(`${TALE}.aims`))) hands.tap('a')
      })
      await player.do('Off for the one who is meant first', async (hands) => { await player.until('somebody is meant', `${TALE}.aims`); hands.tap('a') })
      await player.until('it is off for one', `${on}.length === studio.desk.party.length - 1`)
    },
  },
  ...([
    ['the stick', (hands: Player['hands']) => { hands.push('left', RIGHT); hands.wait(0.6); hands.let('left'); hands.wait(0.4) }],
    ['the triggers', (hands: Player['hands']) => hands.tap('rt')],
  ] as const).map(([by, another]): Task => ({
    name: `Choose for whom the little blessings are, with ${by}`, scene: 'dry-cellar-tavern', run: async (player) => {
      const [whom, asks, spot] = [`(${TALE}.hit?.actor ?? null)`, `${TALE}.deed !== null`, `[${TALE}.places[${TALE}.leader].x, ${TALE}.places[${TALE}.leader].y].join()`]
      await player.do('Walk', (hands) => { hands.push('left', RIGHT); hands.wait(0.2); hands.let('left') }, { often: true })
      await player.do('To the cleric', async (hands) => { while (!/dagna/.test(await player.ask<string>(`${TALE}.leader`))) hands.tap('rt') }, { often: true })
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await player.do('Find the little blessings', async (hands) => { hands.tap('down'); await lightOn(player, /Little blessings/i, 'right') }, { often: true })
      await player.do('Take all of them', async (hands) => { hands.tap('a'); hands.wait(0.1); if (!(await player.ask(`${TALE}.aims`))) { await player.says('a', /Use it/); hands.tap('a') } })
      await player.until('it asks for whom, and means everybody', `${asks} && ${whom} === null && studio.pad.everybody`)
      const before = await player.ask<string>(spot)
      await player.do('Somebody instead', another, { often: true })
      await player.until('it means somebody', `${asks} && ${whom} !== null && !studio.pad.everybody`)
      await player.says('y', /For everybody/)
      const chosen = await player.ask<string>(whom)
      if ((await player.ask<string>(spot)) !== before) throw new Error('The party has walked away meanwhile.')
      await player.do('For them', async (hands) => { await player.says('a', /blessings/i); hands.tap('a') }, { often: true })
      await player.until('it is on for them, and only for them', `!(${asks}) && (${TALE}.ready.plan['action.guidance']?.on ?? []).join() === ${JSON.stringify(chosen)}`)
      await player.do('Walk on', (hands) => { hands.push('left', RIGHT); hands.wait(0.5); hands.let('left') }, { often: true })
      if ((await player.ask<string>(spot)) === before) throw new Error('The stick does not walk any more.')
    },
  })),
  {
    name: 'Read what a feat does', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.ask(`(${TALE}.calm(), ${TALE}.showJournal(false), true)`)
      await player.do('Open the hero with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(2)); hands.release('lt'); hands.let('left') }, { often: true })
      await player.until('the page of the hero is open', 'studio.desk.page === "hero"')
      await player.do('To the feats', (hands) => { for (let i = 0; i < 4; i++) { hands.tap('rb'); hands.wait(0.1) } })
      await player.until('the feats are there', 'studio.desk.page === "feats"')
      const about = 'document.querySelector("[data-page=feats] .g-about h3")?.textContent'
      const first = await player.ask<string>(about)
      await player.do('Look at the next one', (hands) => hands.tap('down'))
      await player.until('it is told on the right', `${about} !== ${JSON.stringify(first)}`)
    },
  },
  {
    name: 'Find a skill by its tags', scene: 'dry-cellar-tavern', run: async (player) => {
      const on = 'studio.desk.tags.join()'
      await player.do('Straight to the skills, with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(4)); hands.release('lt'); hands.let('left') })
      await player.until('the skills are open', 'studio.desk.page === "skills"')
      await player.do('To the tags', async (hands) => { await player.says('y', /Tags/); hands.tap('y') })
      await player.do('One of them', async (hands) => { await player.says('a', /Only these/); hands.tap('a') })
      await player.until('it is on', `${on}.length > 0`)
      await player.do('Back to the skills', (hands) => hands.tap('y'))
      await player.do('Take one', async (hands) => { await player.says('a', /Take/); hands.tap('a') })
      await player.do('Put it back', (hands) => hands.tap('b'))
      await player.do('All tags off', async (hands) => { await player.says('y', /Clear the tags/, true); hands.tap('y', 0.6) })
      await player.until('they are off', `${on} === ""`)
      await player.do('Close', (hands) => hands.tap('b'))
    },
  },
  {
    name: 'Strike the next enemy', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('The next target', (hands) => hands.tap('rb'), { often: true })
      await player.do('Strike', (hands) => hands.tap('a'), { often: true })
      await player.until('the blow is done', 'studio.deeds().y?.hold?.words === "End turn"', 20)
      await player.do('End the turn', async (hands) => { await player.says('y', /End turn/, true); hands.tap('y', 0.6) }, { often: true })
    },
  },
  {
    name: 'Aim with the stick, then go on with the cross', easier: 'Aim with the stick, then go on with R1', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Point with the stick', (hands) => { hands.push('left', RIGHT); hands.wait(0.4); hands.let('left') }, { often: true })
      await player.do('The one beside it, with the cross', (hands) => hands.tap('right'), { often: true })
    },
  },
  {
    name: 'Look closely at an enemy', easier: 'Look closely at an enemy, with the left thumb', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Look closely', async (hands) => { await player.says('y', /Look closely/); hands.tap('y') })
      await player.do('Read', (hands) => { hands.push('right', DOWN); hands.wait(0.3); hands.let('right') })
      await player.do('Back', (hands) => hands.tap('b'))
    },
  },
  {
    name: 'Look closely at an enemy, with the left thumb', scene: 'moonlit-crypt', run: async (player) => {
      const read = `document.querySelector('.g-look .g-beast-text').scrollTop`
      await myTurn(player)
      await player.do('Look closely', async (hands) => { await player.says('y', /Look closely/); hands.tap('y') })
      await player.do('Read', async (hands) => { await player.says('left-stick', /Read/); hands.push('left', DOWN); hands.wait(0.3) })
      await player.until('the text has moved', `${read} > 100`)
      await player.do('Back, with the stick still pushed', (hands) => hands.tap('b'))
      await player.until('it is closed', '!studio.desk.bestiary.looking')
      await player.do('Let the stick go', (hands) => hands.let('left'))
      await player.do('Look again', (hands) => hands.tap('y'))
      await player.do('Read with the cross', (hands) => { hands.hold('down'); hands.wait(0.4); hands.release('down') })
      await player.until('the text has moved', `${read} > 100`)
      await player.do('The next enemy', async (hands) => { await player.says('rb', /Next enemy/); hands.tap('rb') })
      await player.do('Back', (hands) => hands.tap('b'))
    },
  },
  {
    name: 'Aim with the stick, then go on with R1', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Point with the stick', (hands) => { hands.push('left', RIGHT); hands.wait(0.4); hands.let('left') }, { often: true })
      await player.do('The next one', (hands) => hands.tap('rb'), { often: true })
    },
  },
  {
    name: 'Use a skill in a fight', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Point at somebody', (hands) => { hands.push('left', RIGHT); hands.wait(0.3); hands.let('left') }, { often: true })
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await player.do('Three places on, with the cross', (hands) => { hands.tap('right'); hands.tap('right'); hands.tap('right') }, { often: true })
      await player.do('Another row', (hands) => hands.tap('down'), { often: true })
      await player.do('Out again', (hands) => hands.tap('b'), { often: true })
    },
  },
  // Somebody may strike on the way: A says so, above the bar, and the same A goes.
  {
    name: 'Make a dangerous move', scene: 'counting-house', run: async (player) => {
      await player.until('somebody acts', 'studio.commander?.actor && !studio.session.snapshot.busy', 40)
      await player.do('Point at a place', (hands) => { hands.push('left', RIGHT); hands.wait(0.25); hands.let('left') }, { often: true })
      // An enemy beside them, so that walking there is dangerous. All others are far away.
      const who = await player.ask<string | null>(`(() => {
        const { session, commander } = studio, { actor } = commander, state = structuredClone(session.snapshot.state), { positions } = state.encounter
        const [foe, ...others] = Object.keys(state.creatures).filter((id) => state.creatures[id].side === 'monsters' && positions[id]), at = positions[actor]
        for (const id of others) delete positions[id]
        // Whoever has not acted yet is caught unawares, and strikes at nobody.
        state.encounter.acted = Object.keys(state.creatures)
        for (const [dx, dy] of [[-1, 0], [0, 1], [0, -1], [1, 0], [-1, 1], [-1, -1], [1, 1], [1, -1]]) {
          positions[foe] = { ...at, x: at.x + dx, y: at.y + dy }
          session.put(structuredClone(state))
          const intent = commander.intent(commander.hit)
          if (intent?.command?.type === 'move' && !intent.then && commander.openingsOf(intent.command).length > 0) return actor
        }
        return null
      })()`)
      if (!who) throw new Error('There is no dangerous move.')
      const place = `JSON.stringify(studio.session.snapshot.state.encounter.positions[${JSON.stringify(who)}])`
      const from = await player.ask<string>(place)
      const asks = `studio.commander.waitsForYes?.danger && /^Danger: .* may strike first.*again to move$/.test(document.querySelector('.g-asks')?.textContent)`
      await player.do('Go there', async (hands) => { await player.says('a', /Go or strike/); hands.tap('a') }, { often: true })
      await player.until('it says what is dangerous, and what to press', asks)
      await player.do('No, wait', async (hands) => { await player.says('b', /Back/); hands.tap('b') }, { often: true })
      await player.until('it asks no more', 'studio.commander.waitsForYes === null')
      if (await player.ask(place) !== from) throw new Error('They have gone without a yes.')
      await player.do('Go there after all', (hands) => hands.tap('a'), { often: true })
      await player.until('it asks again', asks)
      await player.do('Yes, go', async (hands) => { await player.says('a', /Yes, go/); hands.wait(0.4); hands.tap('a') }, { often: true })
      await player.until('they have gone', `${place} !== ${JSON.stringify(from)}`, 20)
    },
  },
  // The first A shows the way, the second one goes: the same thumb on the same button.
  {
    name: 'Walk into range for a spell, after a second look', scene: 'counting-house', run: async (player) => {
      await player.ask(`studio.set({ confirms: 'always' })`)
      await player.until('somebody acts', 'studio.commander?.actor && !studio.session.snapshot.busy', 40)
      const { caster, x, y } = await player.ask<{ caster: string; x: number; y: number }>(`(() => {
        const { session, commander } = studio, state = structuredClone(session.snapshot.state), { encounter } = state
        const wizard = 'iselin'
        encounter.turns[wizard] = structuredClone(encounter.turns[commander.actor])
        encounter.current = encounter.order.findIndex((it) => it.creature === wizard)
        const [foe, ...others] = Object.keys(state.creatures).filter((id) => state.creatures[id].side === 'monsters' && encounter.positions[id])
        for (const id of others) delete encounter.positions[id]
        const [width, height] = session.scene.size
        // The first square from which they have to walk, and nobody may strike.
        for (let y = 1; y < height; y++) for (let x = 1; x < width; x++) {
          encounter.positions[foe] = { x, y, layer: 0 }
          session.put(structuredClone(state))
          const spell = commander.options?.spells.find((it) => it.spell === 'action.ray-of-frost')
          if (!spell) continue
          if (!commander.armed) commander.arm({ kind: 'spell', spell: spell.spell, book: spell.book, level: spell.level })
          commander.pointAt(foe)
          const intent = commander.intent(commander.hit)
          if (intent?.then?.type === 'cast' && !commander.hint().openings) return { caster: wizard, ...encounter.positions[wizard] }
        }
        return { caster: '', x: 0, y: 0 }
      })()`)
      if (!caster) throw new Error('There is no square far enough away.')
      const at = `studio.session.snapshot.state.encounter.positions[${JSON.stringify(caster)}]`
      await player.until('the wizard acts', `studio.commander.actor === ${JSON.stringify(caster)}`)
      await player.ask(`(() => { const it = studio.commander.options.spells.find((it) => it.spell === 'action.ray-of-frost'); if (!studio.commander.armed) studio.commander.arm({ kind: 'spell', spell: it.spell, book: it.book, level: it.level }) })()`)
      await player.do('Next one', (hands) => hands.tap('rb'), { often: true })
      await player.do('Cast it', async (hands) => { await player.says('a', /There/); hands.tap('a') }, { often: true })
      await player.until('it asks', `/ first$/.test(studio.commander.waitsForYes?.why ?? '') && /again to do it/.test(document.querySelector('.g-asks')?.textContent)`)
      if (!await player.ask(`${at}.x === ${x} && ${at}.y === ${y}`)) throw new Error('They have gone without a yes.')
      await player.do('No, wait', async (hands) => { await player.says('b', /Back/); hands.tap('b') }, { often: true })
      await player.until('it asks no more, and the spell is still there', 'studio.commander.waitsForYes === null && studio.commander.armed?.kind === "spell"')
      await player.do('Cast it after all', (hands) => hands.tap('a'), { often: true })
      await player.until('it asks again', 'studio.commander.waitsForYes !== null')
      await player.do('Yes, go', async (hands) => { await player.says('a', /Yes, go/); hands.tap('a') }, { often: true })
      await player.until('they have walked and cast', `(${at}.x !== ${x} || ${at}.y !== ${y}) && studio.session.snapshot.log.some((l) => /casts Ray of Frost/.test(l.text))`, 20)
    },
  },
  {
    name: 'Strike every blow of a full attack', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await betweenTwo(player)
      const blows = 'studio.commander.attacksLeft'
      const aimed = 'studio.commander.hit?.actor'
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await bothBlades(player)
      await takeBlade(player)
      await player.do('The first blow', async (hands) => { await player.says('a', /There/); hands.wait(0.3); hands.tap('a') }, { often: true })
      await player.until('one more is left, and it says so', `${blows}?.left === 1 && /1 more attack/.test(document.querySelector('.g-attacks-left')?.textContent)`, 20)
      // Whoever forgets it is asked once.
      await player.do('End the turn too early', (hands) => { hands.hold('y'); hands.wait(1); hands.release('y') })
      await player.until('it asks', `${blows}?.asks`)
      const first = await player.ask<string>(aimed)
      await player.do('Into the skills again, where the same blade goes on', (hands) => hands.tap('x'))
      await takeBlade(player)
      await player.until('it is being aimed', `studio.commander.armed?.kind === 'full-attack' && ${aimed} === '${first}'`)
      await player.do('The second blow', async (hands) => { hands.wait(0.3); await player.says('a', /There/); hands.tap('a') }, { often: true })
      await player.until('nothing is left', `studio.commander.actor === 'pell' && !${blows} && studio.commander.armed === null`, 20)
    },
  },
  {
    name: 'Strike one blow after the other with the same button', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await betweenTwo(player)
      const left = `studio.commander.options?.fullAttack`
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await bothBlades(player)
      await takeBlade(player)
      await player.do('The first blow', (hands) => { hands.wait(0.3); hands.tap('a') }, { often: true })
      await player.until('one more is left', `${left}?.running && ${left}.slots.length === 1`, 20)
      await player.do('The second blow', (hands) => hands.tap('a'), { often: true })
      await player.until('nothing is left', `studio.commander.actor === 'pell' && !${left}.running`, 20)
    },
  },
  {
    name: 'Use a skill in a fight, with the stick alone', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Point at somebody', (hands) => { hands.push('left', RIGHT); hands.wait(0.3); hands.let('left') }, { often: true })
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await player.do('Three places on', (hands) => { for (let i = 0; i < 3; i++) (hands.push('left', RIGHT), hands.wait(0.05), hands.let('left')) }, { often: true })
      await player.do('Out again', (hands) => hands.tap('b'), { often: true })
    },
  },
  {
    name: 'Next weapons on the road', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.until('walking about', TALE)
      await player.ask(SECOND_SET)
      await player.says('left', /Weapons/)
      await player.says('right', /Gear/)
      await player.do('The next weapons', (hands) => hands.tap('left'), { often: true })
      await player.until('the set after the empty one is in hand', `${SET_IN_USE} === 2`, 2)
    },
  },
  {
    name: 'Change the weapons', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.says('b', /Weapon sets/, true)
      await player.do('Another weapon set', (hands) => { hands.hold('b'); hands.wait(0.3); hands.push('left', spoke(4)); hands.wait(0.1); hands.release('b'); hands.let('left') }, { often: true })
    },
  },
  {
    name: 'Change the weapons out of the skills', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.ask(SECOND_SET)
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await player.says('b', /Weapon sets/, true)
      await player.do('Open the wheel and point', (hands) => { hands.hold('b'); hands.wait(0.3); hands.push('left', spoke(4)); hands.wait(0.1) }, { often: true })
      await player.says('b', /Let go: take it/)
      await player.do('Take it', (hands) => { hands.release('b'); hands.let('left') }, { often: true })
      await player.until('the third set is in hand', `${SET_IN_USE} === 2`, 2)
    },
  },
  {
    name: 'Walk from the skills onto the weapon sets', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.ask(SECOND_SET)
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      const on = `document.querySelector('.g-bar-sets [data-pad-on]')?.getAttribute('aria-label') ?? ''`
      const right = (hands: Hands) => { hands.push('left', RIGHT); hands.wait(0.05); hands.let('left') }
      for (let i = 0; i < 14 && !(await player.ask<string>(on)); i++) await player.do('One on', right, { often: true })
      if (!(await player.ask<string>(on))) throw new Error(`The light never comes to the weapon sets. It is on: ${await player.light()}`)
      // And back into the bar, the way one came.
      await player.do('Back to the skills', (hands) => { hands.push('left', LEFT); hands.wait(0.05); hands.let('left') })
      await player.until('the light is in the bar', 'studio.desk.light !== null', 1)
      await player.do('To the sets again', right)
      for (let i = 0; i < 4 && !/^Set III/.test(await player.ask<string>(on)); i++) await player.do('To the third one', (hands) => { const way = i % 2 === 0 ? DOWN : LEFT; hands.push('left', way); hands.wait(0.05); hands.let('left') })
      await player.do('Take it', (hands) => hands.tap('a'), { often: true })
      await player.until('the third set is in hand', `${SET_IN_USE} === 2`, 2)
    },
  },
  {
    name: 'Read what happened in the fight', easier: 'Read what happened in the fight, line by line', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Open the combat log', (hands) => hands.tap('back'))
      await player.until('the log is open', 'studio.side === "log"')
      await player.do('Read', (hands) => { hands.push('right', UP); hands.wait(0.3); hands.let('right') })
      await player.do('Close it', async (hands) => { await player.says('b', /Close the log/); hands.tap('b') })
      await player.until('the log is closed', 'studio.side === null && !studio.pad.hud')
      await player.do('Open it again', (hands) => hands.tap('back'))
      await player.until('the light is in it', `document.querySelector('[data-pad-on]')?.closest('.g-log')`)
      await player.do('Leave it open', (hands) => hands.tap('x'))
      await player.until('the log stays open', 'studio.side === "log" && !studio.pad.hud')
      await player.do('Close it from outside', async (hands) => { await player.says('b', /Close the log/); hands.tap('b') })
      await player.until('it is closed again', 'studio.side === null')
    },
  },
  {
    name: 'Read what happened in the fight, line by line', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Open the combat log', (hands) => hands.tap('back'))
      await player.until('the light is on the newest line', `document.querySelector('[data-pad-on]')?.closest('.g-log-lines')`)
      await player.do('Read up to the first line', (hands) => { hands.push('left', UP); hands.wait(2); hands.let('left') })
      await player.until('it is still in the log', `document.querySelector('[data-pad-on]')?.closest('.g-log') && document.querySelector('.g-log-lines').scrollTop < 5`)
      await player.do('Down again', (hands) => { hands.push('left', DOWN); hands.let('left') })
      await player.do('Unfold a line', async (hands) => { await player.says('a', /./); hands.tap('a') })
      await player.do('Close it with the button that opened it', async (hands) => { await player.says('back', /Close the log/); hands.tap('back') })
      await player.until('the log is closed', 'studio.side === null && !studio.pad.hud')
    },
  },
  {
    name: 'Read what happened on the road', scene: 'raven-bluff', run: async (player) => {
      const open = async () => {
        await player.do('Open the log', (hands) => hands.tap('back', 0.7))
        await player.until('the light is in it', `document.querySelector('[data-pad-on]')?.closest('.g-log')`)
      }
      await open()
      await player.do('Close it', async (hands) => { await player.says('b', /Close the log/); await player.says('back', /Close the log/); hands.tap('b') })
      await player.until('the log is closed', 'studio.side === null && !studio.pad.hud')
      await open()
      await player.do('Leave it open', (hands) => hands.tap('x'))
      await player.until('the log stays open', 'studio.side === "log" && !studio.pad.hud')
      await player.says('back', /Close the log/, true)
      await player.do('Close it from outside', async (hands) => { await player.says('b', /Close the log/); hands.tap('b') })
      await player.until('it is closed again', 'studio.side === null')
    },
  },
  {
    name: 'Put the bar in order', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Into the skills', (hands) => hands.tap('x'))
      await player.do('Change the bar', async (hands) => { await player.says('y', /Change the bar/); hands.tap('y') })
      await player.do('To the book and back', async (hands) => { await player.says('rb', /To the book/); hands.tap('rb'); hands.tap('rb') })
      await player.do('Take something up and lay it down', async (hands) => { await player.says('a', /Take it up/); hands.tap('a'); hands.tap('right'); hands.tap('a') })
      await player.do('Undo', async (hands) => { await player.says('back', /Undo/); hands.tap('back') })
      await player.do('Done', (hands) => hands.tap('b'))
    },
  },
  {
    name: 'Put a skill of the lower bar into the own one', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Into the skills', (hands) => hands.tap('x'))
      await player.do('Change the bar', async (hands) => { await player.says('y', /Change the bar/); hands.tap('y') })
      await player.do('To the book', async (hands) => { await player.says('rb', /To the book/); hands.tap('rb') })
      await player.do('Go to the attack', async (hands) => { for (let i = 0; i < 30 && !(await player.ask<boolean>(`studio.desk.chosen?.includes('"kind","attack"')`)); i++) hands.tap('down') })
      await player.do('Take it', async (hands) => { await player.says('a', /Take it/); hands.tap('a') })
      await player.until('it is in the hand', `studio.desk.carried?.what.kind === 'attack'`, 1)
      await player.do('Lay it down', async (hands) => { await player.says('a', /Lay it here|Swap/); hands.tap('a') })
      await player.until('it lies in both rows', `studio.desk.bar(studio.desk.selected).filter((it) => it?.kind === 'attack').length === 2`, 1)
      await player.do('Done', (hands) => hands.tap('b'))
    },
  },
  {
    name: 'Take things from a chest', scene: 'hall-of-old-tricks', run: async (player) => {
      await player.do('To the chest', async (hands) => { for (let i = 0; i < 6 && (await player.deeds()).y?.words !== 'Take all'; i++) (hands.tap('rb'), hands.wait(0.2)) }, { often: true })
      await player.do('Take all', async (hands) => { await player.says('y', /Take all/); hands.tap('y') }, { often: true })
    },
  },
  {
    name: 'Read a letter in the library', scene: 'hall-of-old-tricks', run: async (player) => {
      // The chest it lies in is behind traps. Here the party has it already.
      await player.ask(`(() => {
        const tale = ${TALE}, game = structuredClone(tale.game.world.game)
        Object.values(game.items).find((it) => it.base === 'item.builders-letter').where = { at: 'in', container: 'bag' }
        tale.game = { ...tale.game, world: { ...tale.game.world, game } }
        tale.session.put(tale.game.world.game)
        return true
      })()`)
      await player.until('there is something to read', `${TALE}.unread === 1`, 20)
      await player.do('Open the journal with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(1)); hands.release('lt'); hands.let('left') }, { often: true })
      await player.until('the book is open', 'document.querySelector(".g-book")')
      await player.do('On to the library', async (hands) => { for (let i = 0; i < 4 && (await player.ask('studio.desk.page')) !== 'library'; i++) { hands.tap('rb'); hands.wait(0.1) } })
      await player.until('the letter is open', `document.querySelector('[data-page=library] .g-reading h2, [data-page=library] .g-reading h3')?.textContent.includes("The Builder's Letter")`)
      await player.until('it counts as read', `${TALE}.unread === 0`)
      await player.do('Close the book', (hands) => hands.tap('b'))
      await player.until('the book is closed', '!document.querySelector(".g-book")')
    },
  },
  {
    name: 'Sort the bag', easier: 'Sell what is marked, with A', scene: 'dry-cellar-tavern', run: async (player) => {
      await markRow(player)
      await player.do('For sale', async (hands) => { await player.says('rs', /sale/); hands.tap('rs') })
      await player.do('Another kind of things', (hands) => { hands.push('right', RIGHT); hands.wait(0.1); hands.let('right') }, { often: true })
      await player.do('Another weapon set', async (hands) => { await player.says('ls', /Next set/); hands.tap('ls') })
    },
  },
  {
    name: 'Show only what the hero can wear, then only what they can use up', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('Open the gear with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(3)); hands.release('lt'); hands.let('left') }, { often: true })
      await player.until('the page is open', 'studio.desk.page === "gear"')
      await player.do('Only what they can wear', (hands) => { hands.push('right', RIGHT); hands.wait(0.1); hands.let('right') }, { often: true })
      await player.until('the filter is on', `studio.desk.kind === 'wearable'`)
      await player.do('The same for another hero', (hands) => hands.tap('rt'), { often: true })
      await player.until('it is still on', `studio.desk.kind === 'wearable'`)
      for (const at of [null, 'usables']) {
        await player.do(at ? 'Only what they can use up' : 'All', (hands) => { hands.push('right', LEFT); hands.wait(0.1); hands.let('right') }, { often: true })
        await player.until(at ? 'the other filter is on' : 'everything shows', `studio.desk.kind === ${JSON.stringify(at)}`)
      }
    },
  },
  {
    name: 'Sell what is marked, with A', scene: 'dry-cellar-tavern', run: async (player) => {
      await markRow(player)
      await player.do('What to do with these', async (hands) => { await player.says('a', /With these/); hands.tap('a') })
      await player.until('the light is on it', `/next merchant/.test(document.querySelector('[data-pad-on]')?.textContent)`)
      // A question that has just opened takes no press for a third of a second.
      await player.look(0.1)
      await player.do('For the next merchant', (hands) => hands.tap('a'))
      await player.until('it is for sale', `document.querySelector('.g-bag')?.querySelector('.ui-item-sale')`)
    },
  },
  {
    name: 'Write a turn into the score and play it', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      await player.do('Open the score with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(7)); hands.release('lt'); hands.let('left') })
      await player.until('it is open', 'studio.session.score.open')
      await player.do('The next target', (hands) => hands.tap('rb'))
      await player.do('Write a blow', (hands) => hands.tap('a'))
      await player.do('Onto the sheet', async (hands) => { await player.says('y', /Sheet/); hands.tap('y') })
      await player.do('A beat later', async (hands) => { await player.says('rb', /later/); hands.tap('rb') })
      await player.do('Play', async (hands) => { await player.says('y', /Play/, true); hands.tap('y', 0.6) })
    },
  },
  {
    name: 'Go back to a turn that was ended too early', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      // Two heroes one after the other, whatever the dice have said.
      await player.ask(`(() => {
        const { session, desk, commander } = studio, state = structuredClone(session.snapshot.state), { encounter } = state
        const ours = (it) => desk.party.includes(it.creature), mine = encounter.order.find((it) => it.creature === commander.actor)
        const [friend, ...others] = encounter.order.filter((it) => ours(it) && it !== mine)
        encounter.order = [mine, friend, ...encounter.order.filter((it) => !ours(it)), ...others]
        encounter.current = 0
        session.put(state)
      })()`)
      const first = await player.ask<string>('studio.commander.actor')
      await player.do('End the turn', async (hands) => { await player.says('y', /End turn/, true); hands.tap('y', 0.6) }, { often: true })
      await player.until('the next hero acts', `studio.commander.actor && studio.commander.actor !== ${JSON.stringify(first)} && !studio.session.snapshot.busy`, 20)
      await player.until('the first one can be seen to go on', `document.querySelector('.g-hero[data-person="${first}"][data-ended]')`, 5)
      await player.do('Back to the first', async (hands) => { await player.says('lt', /Other hero/); hands.tap('lt') }, { often: true })
      await player.until('they act again', `studio.commander.actor === ${JSON.stringify(first)} && !studio.session.snapshot.busy`, 10)
      await player.do('End it again', async (hands) => { await player.says('y', /End turn/, true); hands.tap('y', 0.6) }, { often: true })
      await player.until('the next one goes on', `studio.commander.actor && studio.commander.actor !== ${JSON.stringify(first)}`, 20)
    },
  },
  {
    name: 'Gather, and end the turns after the score', scene: 'moonlit-crypt', run: async (player) => {
      await myTurn(player)
      // Whoever comes last cannot wait for anybody: then the game says why.
      await player.do('Gather', (hands) => hands.tap('rs'))
      await player.look(0.4)
      await player.do('Never mind', (hands) => hands.tap('b'))
      await player.until('nobody asks any more', '!studio.session.score.meeting && !studio.session.score.open')
      await player.do('Open the score with the wheel', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(7)); hands.release('lt'); hands.let('left') })
      await player.until('it is open', 'studio.session.score.open')
      await player.do('Onto the sheet', async (hands) => { await player.says('y', /Sheet/); hands.tap('y') })
      await player.do('To the switch', () => lightOn(player, /Afterwards/, 'right'))
      await player.do('End their turns', (hands) => hands.tap('a'))
      await player.until('it is kept', 'studio.settings.endTurns === true')
    },
  },
  {
    name: 'Rest', scene: 'fire-at-the-ford', run: async (player) => {
      await player.do('Open the camp with the wheel of orders', (hands) => { hands.hold('rt'); hands.wait(0.3); hands.push('left', spoke(6)); hands.release('rt'); hands.let('left') })
      await player.do('Sleep', async (hands) => { await player.says('y', /Sleep/); hands.tap('y') })
      // The pot, and whoever speaks up at the fire. Then the night.
      for (let i = 0; i < 40 && !(await player.ask('studio.dreams.now || studio.tale.night')); i++) {
        if (await player.ask('studio.tale.talk && !studio.tale.busy')) await player.do('Answer', (hands) => hands.tap('a'), { calm: true })
        else await player.look(0.4)
      }
      await player.until('it is dark', 'studio.dreams.dark')
      await player.do('Skip the dream', async (hands) => { await player.says('b', /Skip/); hands.tap('b') })
      await player.until('it is morning', 'studio.tale.night && !studio.dreams.now')
      await player.do('Get up', async (hands) => { await player.says('a', /Get up/); hands.tap('a') })
      await player.until('the day begins', 'studio.tale.night === null')
    },
  },
  {
    name: 'Get up from the ground', scene: 'counting-house', run: async (player) => {
      await myTurn(player)
      await player.ask(`(() => {
        const state = structuredClone(studio.session.snapshot.state), id = studio.commander.actor
        state.instances['on-the-ground'] = { id: 'on-the-ground', feature: 'feature.prone', bearer: { kind: 'creature', id }, source: id, ends: [], state: {} }
        studio.session.put(state)
      })()`)
      await player.until('the bar is that of the ground', `document.querySelector('.g-bars[data-ground]')`, 2)
      await player.do('Into the bar, and up', async (hands) => { hands.tap('x'); await player.says('a', /Use it/); hands.tap('a') }, { often: true })
      await player.until('they stand, and the usual bars are back', `!studio.session.snapshot.busy && !studio.desk.lies(studio.desk.selected) && !document.querySelector('.g-bars[data-ground]')`, 20)
    },
  },
  {
    name: 'Cast a spell with a group of the bar', scene: 'counting-house', run: async (player) => {
      await player.until('the wizard acts', 'studio.commander?.actor && !studio.session.snapshot.busy', 40)
      await player.do('Another hero', (hands) => hands.tap('rt'), { often: true })
      await player.do('Into the skills', (hands) => hands.tap('x'), { often: true })
      await player.do('Find a group', async (hands) => { for (let i = 0; i < 24 && (await player.deeds()).a?.words !== 'Open the group'; i++) hands.tap(i === 11 ? 'down' : 'right') }, { often: true })
      await player.do('Open it, choose the second', (hands) => { hands.tap('a'); hands.tap('right') }, { often: true })
      await player.do('Close it and leave', (hands) => { hands.tap('b'); hands.tap('b') }, { often: true })
    },
  },
  {
    name: 'Change the quality and compare', scene: 'moonlit-crypt', run: async (player) => {
      await player.ask('studio.chooseQuality()')
      await player.until('the page is open', `document.querySelector('[data-pad-on][data-about="low"]')`)
      await player.do('To the lines', (hands) => hands.tap('right'))
      await player.do('To the lamps', () => lightOn(player, /^Lamps\b/, 'down'))
      await player.do('Fewer of them', (hands) => hands.tap('left'))
      await player.until('it counts at once', 'studio.settings.quality === "own" && studio.settings.ownQuality.own.lamps === 3')
      await player.do('Back to the levels', async (hands) => { await player.says('b', /To the levels/); hands.tap('b') })
      await player.do('To Low', () => lightOn(player, /^Low/, 'up'))
      await player.do('Use it', async (hands) => { await player.says('a', /Use this/); hands.tap('a') })
      await player.until('it is in use, and the own one is kept', 'studio.settings.quality === "low" && studio.settings.ownQuality && studio.tuning')
      await player.do('Close', async (hands) => { await player.says('b', /Close|Back/); hands.tap('b') })
      await player.until('the page is closed', '!studio.tuning')
    },
  },
  // Both thumbs work at the same time: the left one is still walking when the right one presses.
  ...[
    { name: 'Talk to somebody without letting go of the stick', to: `${TALE}.middleOf('crumb')` },
    { name: 'Use a door without letting go of the stick', to: '({ x: 19.5, y: 10.5 })' },
  ].map(({ name, to }): Task => ({
    name, scene: 'dry-cellar-tavern', run: async (player) => {
      const way = await towards(player, to)
      await player.do('Walk there', async (hands) => {
        hands.push('left', way)
        await player.until('something to do', '/Talk|Have a look/.test(studio.deeds().a?.words ?? "")')
      }, { often: true, atOnce: true })
      await player.do('Do it', (hands) => hands.tap('a'), { often: true })
      await player.until('they talk', `${TALE}.talk`, 3)
    },
  })),
  {
    name: 'Open a wheel while walking, and choose nothing', scene: 'raven-bluff', run: async (player) => {
      await player.do('Walk', (hands) => { hands.push('left', UP); hands.wait(0.5) })
      await player.do('Have a look at the menu', (hands) => { hands.hold('lt'); hands.wait(0.6); hands.release('lt') })
      if (await player.ask<boolean>(`Boolean(${TALE}.map || studio.desk.page)`)) throw new Error('A page is open that nobody has chosen.')
      const before = await player.ask<number>(`${TALE}.middleOf(${TALE}.leader).y`)
      await player.do('Go on walking', (hands) => hands.wait(0.5))
      if (await player.ask<number>(`${TALE}.middleOf(${TALE}.leader).y`) === before) throw new Error('Nobody walks any more, although the stick is pushed.')
    },
  },
  {
    name: 'Think again in the middle of a wheel', scene: 'dry-cellar-tavern', run: async (player) => {
      await player.do('Look at a place on the wheel, and go back to the middle', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(3)); hands.wait(0.4); hands.let('left'); hands.wait(0.4); hands.release('lt'); hands.wait(0.3) })
      if (await player.ask<boolean>(`Boolean(studio.desk.wheel || studio.desk.page || ${TALE}.map)`)) throw new Error('The middle of the wheel has chosen something.')
    },
  },
  {
    name: 'Choose from a wheel without haste', scene: 'dry-cellar-tavern', run: async (player) => {
      const open = async (late: number) => {
        await player.do('Open the gear', (hands) => { hands.hold('lt'); hands.wait(0.3); hands.push('left', spoke(3)); hands.wait(0.6); hands.release('lt'); hands.wait(late); hands.let('left') })
        await player.until('the page is open', 'studio.desk.page === "gear"')
        const on = await player.light()
        await player.do('Close', (hands) => hands.tap('b'))
        return on
      }
      const [quick, slow] = [await open(0.02), await open(0.3)]
      if (quick !== slow) throw new Error(`The stick that chose from the wheel went on in the page: the light is on "${slow}" instead of "${quick}".`)
    },
  },
  {
    name: 'Make a hero', scene: 'festival-green', run: async (player) => {
      const chapter = (id: string) => player.until(`the chapter "${id}"`, `document.querySelector('dialog.cs')?.dataset.chapter === '${id}'`)
      await player.ask('(studio.edit(), void studio.make().then((scene) => scene && studio.play(7, scene)), true)')
      await chapter('story')
      await player.until('the light is there', 'document.querySelector("dialog.cs [data-pad-on]")')
      await player.look()
      // There is only one species, so that one is said already.
      await player.do('Begin with the first word', (hands) => hands.tap('a'))
      await chapter('sex')
      await player.do('Be a woman', (hands) => hands.tap('a'))
      await player.until('the light is on the next open chapter', `document.querySelector('.cs-chapter[data-pad-on]')?.textContent.startsWith('Looks')`)
      await player.do('Go on', (hands) => hands.tap('a'))
      await chapter('looks')
      await player.do('Take the second stranger', async (hands) => { hands.tap('right'); hands.tap('a') })
      await player.until('somebody is there', 'studio.making.has("looks")')
      const hair = 'studio.making.choice.looks.hair'
      await player.do('Go to the color of the hair', async (hands) => { await lightOn(player, /Color of hair/, 'down', 4) })
      const [was, light] = [await player.ask<string>(hair), await player.light()]
      await player.do('Press it', (hands) => { hands.tap('a'); hands.wait(0.2) })
      if ((await player.ask<string>(hair)) !== was) throw new Error(`A press on ${light} has changed the color from ${was} to ${await player.ask(hair)}.`)
      await player.do('Another color with the cross', (hands) => { hands.tap('right'); hands.wait(0.2) })
      if ((await player.ask<string>(hair)) === was || (await player.light()) !== light) throw new Error('The cross has not changed the color.')
      const now = await player.ask<string>(hair)
      await player.do('Back to the list with the stick', (hands) => { hands.push('left', LEFT); hands.wait(0.05); hands.let('left'); hands.wait(0.2) })
      await player.until('the light is on this chapter in the list', `document.querySelector('.cs-chapter[data-pad-on]')?.textContent.startsWith('Looks')`)
      if ((await player.ask<string>(hair)) !== now) throw new Error('The stick has changed the color.')
      await player.do('Turn to the class', async (hands) => { for (let i = 0; i < 12 && (await player.ask('document.querySelector("dialog.cs").dataset.chapter')) !== 'class'; i++) { hands.tap('rb'); hands.wait(0.05) } })
      await chapter('class')
      await player.do('Become a wizard', async (hands) => { await lightOn(player, /Wizard/, 'down', 6); hands.tap('a') })
      await player.do('See all levels', async (hands) => { await player.says('x', /All levels/); hands.tap('x') })
      await player.until('the levels are there', 'document.querySelector(".cs-levels")')
      await player.do('Close them', (hands) => hands.tap('b'))
      await player.do('Turn to the abilities', async (hands) => { for (let i = 0; i < 4 && (await player.ask('document.querySelector("dialog.cs").dataset.chapter')) !== 'scores'; i++) { hands.tap('rb'); hands.wait(0.05) } })
      await chapter('scores')
      await player.do('Be clever', async (hands) => { for (let i = 0; i < 3; i++) hands.tap('right'); for (let i = 0; i < 5; i++) hands.tap('up'); await player.says('a', /Give/); hands.tap('a') })
      if (await player.ask<number>('studio.making.choice.scores.int') !== 15) throw new Error(`Up five times has to be 15. ${await player.where()}`)
      await player.do('Turn to the feats', (hands) => { hands.tap('rb'); hands.wait(0.05); hands.tap('rb') })
      await chapter('feats')
      await player.until('only what is possible is there', `document.querySelector('[data-tag="Possible now"][data-on]')`)
      await player.do('Take the first feat', (hands) => hands.tap('a'))
      await player.until('it is chosen', '(studio.making.made.picks.feats ?? []).length === 1')
      await player.do('Take that back', (hands) => hands.tap('back'))
      await player.until('it is gone', '(studio.making.made.picks.feats ?? []).length === 0')
      await player.do('Go to the story', async (hands) => { await player.says('b', /To the list/); hands.tap('b'); hands.wait(0.1); await player.says('b', /My story/); hands.tap('b') })
      await chapter('story')
      const ASKS = `document.querySelector('.cs-asked[open]')?.textContent.includes('waits for you') && document.querySelector('[data-pad-on]')?.textContent.endsWith('Stay')`
      await player.do('Press back once too often', (hands) => hands.tap('b'))
      await player.until('it asks at once', ASKS)
      await player.do('And once more', (hands) => hands.tap('b'))
      await player.until('the question is gone', `!document.querySelector('.cs-asked')`)
      if (await player.ask<boolean>('!studio.making')) throw new Error('Two presses have led out of the page.')
      await player.do('Ask to leave', (hands) => { hands.tap('b'); hands.wait(0.2) })
      await player.until('it asks', ASKS)
      await player.do('Stay', (hands) => hands.tap('a'))
      await player.until('it goes on', `studio.making && !document.querySelector('.cs-asked')`)
      await player.do('Let fate choose the rest', async (hands) => { await player.says('y', /fate/); hands.tap('y') })
      await player.until('nothing is open', 'studio.making.wrong === null')
      await player.do('Begin', async (hands) => { await player.says('a', /go|Press/); hands.tap('y') })
      await player.until('the day can be prepared', 'studio.desk?.page === "spells"', 20)
    },
  },
  {
    // A rogue has so many points that their places fill several rows.
    name: 'Choose what the favored class brings', scene: 'festival-green', run: async (player) => {
      const chapter = (id: string) => player.until(`the chapter "${id}"`, `document.querySelector('dialog.cs')?.dataset.chapter === '${id}'`)
      await player.ask('(studio.edit(), void studio.make().then((scene) => scene && studio.play(7, scene)), true)')
      await chapter('story')
      await player.do('Turn to the class', async (hands) => { for (let i = 0; i < 12 && (await player.ask('document.querySelector("dialog.cs").dataset.chapter')) !== 'class'; i++) { hands.tap('rb'); hands.wait(0.05) } })
      await chapter('class')
      await player.do('Become a rogue', async (hands) => { await lightOn(player, /Rogue/, 'down', 8); hands.tap('a') })
      await player.ask('(studio.making.fate(() => 0.5), true)')
      await player.until('nothing is open', 'studio.making.wrong === null')
      await player.do('Turn to the skills', async (hands) => { for (let i = 0; i < 12 && (await player.ask('document.querySelector("dialog.cs").dataset.chapter')) !== 'skills'; i++) { hands.tap('rb'); hands.wait(0.05) } })
      await chapter('skills')
      // Whoever does not see them does not know that there is a choice.
      const hidden = await player.ask<string[]>(`[...document.querySelectorAll('.cs-place')].filter((it) => /point more/.test(it.textContent)).filter((it) => { const { left, top, width, height } = it.getBoundingClientRect(); return ![0.1, 0.9].every((part) => it.contains(document.elementFromPoint(left + width / 2, top + height * part))) }).map((it) => it.textContent)`)
      if (hidden.length > 0) throw new Error(`Cut off: ${hidden.join(', ')}.`)
      await player.do('Take the skill point', async (hands) => { await lightOn(player, /1 hit point more/, 'up', 8); hands.tap('right'); await player.says('a', /Choose/); hands.tap('a') })
      await player.until('it is chosen', 'studio.making.choice.favored === "skill"')
    },
  },
  {
    name: 'Go up a level', scene: 'fire-at-the-ford', run: async (player) => {
      const chapter = (id: string) => player.until(`the chapter "${id}"`, `document.querySelector('dialog.cs')?.dataset.chapter === '${id}'`)
      const plan = 'studio.desk.plans.get(studio.desk.selected)'
      // Enough for level 5, so another level waits behind the first.
      await player.ask(`(() => {
        const tale = ${TALE}, game = structuredClone(tale.game.world.game)
        for (const { creature } of game.party) game.creatures[creature].experience = 15000
        tale.game = { ...tale.game, world: { ...tale.game.world, game } }
        studio.desk.select(game.party[0].creature)
        tale.session.put(game)
        tale.calm(); tale.showJournal(false)
        return true
      })()`)
      await player.until('the faces flash', 'document.querySelector(".g-hero[data-risen]")', 20)
      await player.until('the way to the level is there', 'document.querySelector(".g-level-chip")')
      await player.do('Take the new level', async (hands) => { await player.says('up', /New level/, true); hands.hold('up'); hands.wait(0.8); hands.release('up') })
      await chapter('class')
      await player.look(0.6)
      await player.do('See what the other hero has', (hands) => hands.tap('rt'))
      await player.until('it is about them', 'studio.desk.selected !== studio.desk.party[0]')
      await player.look()
      await player.do('Back to the first', (hands) => hands.tap('lt'))
      await player.until('it is about the fighter', 'studio.desk.selected === studio.desk.party[0]')
      await player.look()
      await player.do('Stay a fighter', async (hands) => { await lightOn(player, /Fighter/, 'up', 4); hands.tap('a') })
      await player.until('the class is chosen', `${plan}?.into === 'class.fighter'`)
      await player.do('Go on', (hands) => hands.tap('y'))
      await chapter('scores')
      await player.do('Raise an ability', (hands) => hands.tap('a'))
      await player.until('it is raised', `${plan}.raise?.length === 1`)
      await player.do('Take that back, and choose the next one', (hands) => { hands.tap('back'); hands.wait(0.05); hands.tap('right'); hands.tap('a') })
      await player.until('another one is raised', `${plan}.raise?.length === 1`)
      await player.do('Go on', (hands) => hands.tap('y'))
      // The skill points go on as before by themselves, so the next open thing is a feat.
      await chapter('feats')
      const points = `Object.values(${plan}.skills ?? {}).reduce((sum, n) => sum + n, 0)`
      await player.until('the skill points are spent', `${points} === 3`)
      await player.until('only what is possible is there', `document.querySelector('[data-tag="Possible now"][data-on]')`)
      await player.do('Take the first feat', (hands) => hands.tap('a'))
      await player.until('it is chosen', `${plan}.choices`)
      await player.do('See what changes', async (hands) => { await player.says('b', /To the list/); hands.tap('b'); hands.wait(0.1); await player.says('b', /What changes/); hands.tap('b') })
      await chapter('level')
      await player.do('See what they have learned so far', (hands) => hands.tap('lb'))
      await chapter('learned')
      await player.do('Back to the overview', (hands) => hands.tap('rb'))
      await chapter('level')
      await player.do('Take the level', async (hands) => { await player.says('y', /Take level 4/); hands.tap('y') })
      await player.until('the next one is offered', `!${plan} && document.querySelector('dialog.cs')?.dataset.chapter === 'class'`)
      await player.do('Leave', async (hands) => { hands.tap('b'); hands.wait(0.1); await player.says('b', /What changes/); hands.tap('b'); hands.wait(0.1); await player.says('b', /Back/); hands.tap('b') })
      await player.until('the page of the hero is there', 'studio.desk.page === "hero"')
    },
  },
  {
    name: 'Go up one after the other', scene: 'fire-at-the-ford', run: async (player) => {
      const plan = 'studio.desk.plans.get(studio.desk.selected)'
      const title = (text: string) => `document.querySelector('dialog.cs h2')?.textContent === '${text}'`
      // Enough for level 4, and no more: each of them has one level to take.
      await player.ask(`(() => {
        const tale = ${TALE}, game = structuredClone(tale.game.world.game)
        for (const { creature } of game.party) game.creatures[creature].experience = 9000
        tale.game = { ...tale.game, world: { ...tale.game.world, game } }
        studio.desk.select(game.party[0].creature)
        tale.session.put(game)
        tale.calm(); tale.showJournal(false)
        return true
      })()`)
      await player.until('the way to the level is there', 'document.querySelector(".g-level-chip")', 20)
      await player.do('Take the new level', async (hands) => { await player.says('up', /New level/, true); hands.hold('up'); hands.wait(0.8); hands.release('up') })
      await player.until('the class is asked for', `document.querySelector('dialog.cs')?.dataset.chapter === 'class'`)
      await player.look(0.6)
      await player.do('Stay a fighter', async (hands) => { await lightOn(player, /Fighter/, 'up', 4); hands.tap('a') })
      await player.until('the class is chosen', `${plan}?.into === 'class.fighter'`)
      await player.do('The rest can wait', async (hands) => { await player.says('b', /What changes/); hands.tap('b') })
      await player.until('the overview is there', `document.querySelector('dialog.cs')?.dataset.chapter === 'level'`)
      await player.do('Take the level', async (hands) => { await player.says('y', /Take level 4/); hands.tap('y') })
      await player.until('it asks who is next', title('Who is next?'))
      await player.look()
      await player.do('The one on whom the light is', async (hands) => { await player.says('a', /Go up/); hands.tap('a') })
      await player.until('it is about somebody else, and their class', `studio.desk.selected !== studio.desk.party[0] && document.querySelector('dialog.cs')?.dataset.chapter === 'class'`)
    },
  },
]
