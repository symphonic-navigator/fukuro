# Add a story hook in code

Use this when options depend on something that YAML cannot list, such as one option per trinket in the bags. If a condition can say it, use a condition.

## Files

| File | What you do there |
|---|---|
| `hooks.ts` in the folder of the story | The hook. It exports `hooks`, a list |
| or `scripts/` of the game | The same with `defineScript` and `at: options`, for hooks that several stories use: [write-a-script.md](write-a-script.md) |
| the `.yaml` that uses it | `hooks: [{ hook: name, params: { … } }]` on a node, an option or a contribution, on a reaction, on a merchant, or `preflight: { hook: … }` |

## Steps

1. Choose where it runs.

   | `at:` | When | What it can do |
   |---|---|---|
   | `options` | a node shows its options | `ctx.offer({ key, text, … })`, `ctx.withdraw(option)`, `ctx.lock(option, because)` |
   | `reached` | a node is reached, before its lines are said | `ctx.effect({ … })`; `ctx.node` is its ID. The conditions of its lines see what has changed. Stands on a node or a contribution. See [let-somebody-put-something-on.md](let-somebody-put-something-on.md) |
   | `chosen` | an option was picked | `ctx.effect({ … })`, with the same effects as in YAML; `ctx.option` is its ID |
   | `reaction` | a reaction has fired | `ctx.effect({ … })`; `ctx.event` is what it was waiting for. See [react-to-where-the-party-walks.md](react-to-where-the-party-walks.md) |
   | `stock` | a shop opens, and after each deal | `ctx.offer({ key, item, count?, price?, … })`, `ctx.withdraw(entry or item)`, `ctx.terms(item or group, { ratio, refuses, … })` |
   | `preflight` | before an interaction | return `{ allow: true }`, `{ forbid: reason }`, `{ redirect: dialogue }`, `{ ask: { text, yes, no } }` or `null` for "no opinion". `ctx.on`, `ctx.with` and `ctx.to` say what it is about. See [ask-before-a-step.md](ask-before-a-step.md) |

   All of them read with `ctx.state(id, of?, toward?)`, `ctx.test(condition)`, `ctx.held(item or group)`, `ctx.name(id)`, `ctx.speaker` and `ctx.params`.

2. Write it.

   <!-- from: packages/story/examples/tavern/hooks.ts -->
   ```ts
   defineStoryHook({
     name: 'offer-each-trinket', at: 'options',
     doc: 'One option per trinket in the bags.',
     params: z.strictObject({ group: z.string(), to: z.string() }),
     reads: ['group.trinkets'],
     run(ctx) {
       for (const item of ctx.held(ctx.params.group)) {
         ctx.offer({ key: item, text: `Give away ${ctx.name(item)}.`, summary: 'The player gives a trinket away.', effects: [{ take: item, count: 1 }], to: ctx.params.to })
       }
     },
   }),
   ```

3. List everything it looks at in `reads`, and everything it changes in `writes`: states, items, groups, quests, options, facts, and the names of effects such as `equip` or `join`. The proof follows a script by what stands there. A group covers its members.

4. Use it. This is how the tavern does it:

   <!-- from: packages/story/examples/tavern/innkeeper.yaml -->
   ```yaml
   hooks:
     - { hook: offer-each-trinket, params: { group: group.trinkets, to: thanks } }
   ```

5. A hook for a shop works in the same way. This one sells powder of whoever has been beaten:

   <!-- from: stories/tavern/hooks.ts -->
   ```ts
   run(ctx) {
     for (const [beaten, powder] of Object.entries(ctx.params.from)) {
       if (ctx.test({ fate: beaten, is: 'dead' })) ctx.offer({ key: beaten, item: powder, count: 3 })
     }
   },
   ```

   <!-- from: stories/tavern/shop.yaml -->
   ```yaml
   hooks:
     - { hook: sell-powder-of, params: { from: { character.fat-rat: item.rat-powder } } }
   ```

   `writes` lists what it can put on the shelf. For a single thing, `when:` on an entry of the stock is enough: [add-a-merchant.md](add-a-merchant.md).

## Check

```sh
pnpm typecheck
pnpm story list hooks <folder>
pnpm story check <folder>       # no "hook-failed"
```

## Pitfalls

- The same input has to give the same result. No `Math.random()`, no clock, nothing remembered in variables outside.
- Touching something that is not declared stops the hook: nothing it did counts, and the validator reports `hook-failed`.
- `key` has to stay the same for the same thing. The log remembers the option as `hook-name:key`, and a condition can ask for it: `{ option: "offer-each-trinket:item.glass-eye", was: chosen }`.
- The proof counts what `ctx.test` asks like the same condition in YAML: `ctx.test({ held: 'item.herb', 'at-least': 3 })` is played through until somebody has three. So ask with `ctx.test` for numbers, facts and time, and with fixed values. A hook that works out a new question every time cannot be proven, and the check names it.
- `ctx.held` only tells the search whether there is one of something.
