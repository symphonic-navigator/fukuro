// Small, complete definitions to begin with. "pnpm story new" writes them; a test makes sure that they are valid.
import type { Kind } from './names.ts'

export const TEMPLATES: Record<Kind, (name: string) => string> = {
  state: (n) => `id: state.${n}
summary: What this remembers, in one sentence.
owner: world
kind: flag
`,
  character: (n) => `id: character.${n}
summary: Who this is, in one sentence.
name: ${title(n)}
groups: []
dialogue: dialogue.${n}
---
${TEMPLATES.dialogue(n)}`,
  group: (n) => `id: group.${n}
summary: Who or what belongs to it, in one sentence.
name: ${title(n)}
`,
  item: (n) => `id: item.${n}
summary: What it is, in one sentence.
name: ${title(n)}
story: true
sources: [{ where: where the player can find it }]
`,
  place: (n) => `id: place.${n}
summary: What this place is, in one sentence.
name: ${title(n)}
`,
  dialogue: (n) => `id: dialogue.${n}
summary: Who talks about what, in one sentence.
voice: character.${n}
start: [{ to: hello }]
nodes:
  - id: hello
    text: Hello.
    options:
      - { id: who-are-you, text: Who are you?, to: introduction }
      - { id: bye, text: Goodbye., leave: true }
  - { id: introduction, text: Nobody in particular., to: hello }
`,
  quest: (n) => `id: quest.${n}
summary: What it is about, in one sentence.
name: ${title(n)}
start: { happened: entered, with: { place: place.${n} } }
stages:
  - id: look-around
    journal: What the player should know at this point.
    objectives:
      - { id: look, text: Have a look, done: { happened: entered, with: { place: place.${n} }, at-least: 2 } }
outcomes:
  - { id: done, text: How it ended. }
---
${TEMPLATES.place(n)}`,
  merchant: (n) => `id: merchant.${n}
summary: Who sells what, in one sentence.
name: ${title(n)}
stock:
  - { id: first, item: item.${n}, count: 3 }
---
id: item.${n}
summary: What it is, in one sentence.
name: ${title(n)}
price: 10
`,
  reaction: (n) => `id: reaction.${n}
summary: When what happens, in one sentence.
when: { happened: entered, with: { place: place.${n} } }
effects: []
---
${TEMPLATES.place(n)}`,
  bark: (n) => `id: bark.${n}
summary: Who says what in passing, in one sentence.
lines:
  - { id: ${n}-line, text: Something worth a remark. }
`,
  contribution: (n) => `id: contribution.${n}
summary: Who may say what in addition, in one sentence.
when: { happened: entered, with: { place: place.${n} } }
to: { tag: some-tag }
add:
  - { id: ${n}-remark, text: Something new to say., to: ${n}-answer }
nodes:
  - { id: ${n}-answer, text: The answer to it., to: end }
---
${TEMPLATES.place(n)}`,
  playthrough: (n) => `id: playthrough.${n}
summary: What happens, and why it matters, in one sentence.
do: []
expect: []
`,
}
const title = (name: string): string => name.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase())
