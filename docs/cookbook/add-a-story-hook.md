# Add a story hook in code

Use this when options depend on something that YAML cannot list, such as one option per trinket in the bags. If a condition can say it, use a condition.

## Files

| File | What you do there |
|---|---|
| `hooks.ts` in the folder of the story | The hook. It exports `hooks`, a list |
| the `.yaml` that uses it | `hooks: [{ hook: name, params: { … } }]` on a node, an option or a contribution, or `preflight: { hook: … }` |

## Steps

1. Choose where it runs.

   | `at:` | When | What it can do |
   |---|---|---|
   | `options` | a node shows its options | `ctx.offer({ key, text, … })`, `ctx.withdraw(option)`, `ctx.lock(option, because)` |
   | `chosen` | an option was picked | `ctx.effect({ … })`, with the same effects as in YAML; `ctx.option` is its ID |
   | `preflight` | before an interaction | return `{ allow: true }`, `{ forbid: reason }`, `{ redirect: dialogue }` or `null` for "no opinion" |

   All of them read with `ctx.state(id, of?)`, `ctx.test(condition)`, `ctx.held(item or group)`, `ctx.name(id)`, `ctx.speaker` and `ctx.params`.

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

3. List everything it looks at in `reads`, and everything it changes in `writes`: states, items, groups, quests, options, facts. A group covers its members.

4. Use it. This is how the tavern does it:

   <!-- from: packages/story/examples/tavern/innkeeper.yaml -->
   ```yaml
   hooks:
     - { hook: offer-each-trinket, params: { group: group.trinkets, to: thanks } }
   ```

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
- The search only knows what a hook declares. A wrong `reads` makes its proof worthless.
