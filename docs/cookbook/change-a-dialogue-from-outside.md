# Change a dialogue from outside

Use this when an item, a companion, a mythic path or an add-on should bring new options into conversations, take some away, or decide who talks to whom at all. The files of the dialogue stay as they are.

## Files

| File | What you do there |
|---|---|
| any `.yaml` in the folder of the story | One `contribution.` |

## Steps

1. Pick where it goes: one node (`to: { node: counter }`), or every node and dialogue with a tag (`to: { tag: small-talk }`). `pnpm story list tags <folder>` shows the tags.

2. Say when, and what changes. `lines` are said there as well, after those of the node. New options can lead to nodes of the dialogue, or to new `nodes` of your own.

   <!-- story: tavern -->
   ```yaml
   id: contribution.glass-eye-stare
   summary: Whoever has the glass eye can put it on the counter and wait.
   when: { held: item.glass-eye }
   to: { tag: small-talk }
   lines:
     - { id: it-blinks, text: Did it just blink? }
   add:
     - id: stare
       text: (Put the glass eye on the counter.)
       summary: The player lets the glass eye stare at the innkeeper.
       effects: [{ change: state.innkeeper-rapport, of: speaker, by: -1 }]
       to: stared-at
   lock:
     - { option: ask-for-barn, because: He cannot look away from the eye. }
   reword:
     - { option: good-night, text: Good night. All three of us. }
   nodes:
     - { id: stared-at, text: Take. That. Away., to: counter }
   ```

   This one has a mistake on purpose: `good-night` has `leave: true`, and nothing can change the way out. `pnpm story check` says `protected`. Take the `reword` away and it is right.

3. To decide whether an interaction happens at all, use `preflight` with exactly one of `allow: true`, `forbid: reason`, `redirect: dialogue.…`, `ask: { text }` and `hook`. `ask` works before leaving a scene, a rest and a swap: [ask-before-a-step.md](ask-before-a-step.md).

   <!-- story: tavern -->
   ```yaml
   id: contribution.nobody-sells-to-swarms
   summary: Nobody trades with a creature made of insects.
   when: { fact: body, of: speaker, is: swarm }
   preflight: { on: trade, with: group.townsfolk, forbid: They hold the door shut. }
   ```

   The engine itself refuses conversations with the dead, the unconscious, the absent and the hostile. A rule lifts that only if it names it: `even-if: [dead]`.

4. If several contributions want different things, the highest `priority:` has the last word. `priorities:` in `settings.yaml` overrules them.

## Check

```sh
pnpm story stamp <folder> && pnpm story check <folder>
pnpm story why good-night <folder>     # who changes this option
pnpm story talk character.innkeeper <folder>     # type "why" to see what became of every option
```

## Pitfalls

- Options with `leave: true` or `protected: true` cannot be removed, locked, replaced or reworded.
- The options you add need permanent IDs too. `stamp` does that.
- Preflight and options are asked for again and again, also just to highlight something. They never change anything; effects belong to an option.
- To replace a whole conversation, redirect to another dialogue instead of removing every option.
