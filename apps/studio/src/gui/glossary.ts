// The words of the rules that have an explanation, from the content of the game. How to add one: docs/cookbook/explain-a-word.md.
import type { Content } from '@fukuro/rules'
import { Glossary } from '@fukuro/ui'

export const glossaryOf = (content: Content): Glossary => new Glossary(content.ofKind('term').map(({ id, name, text, of, also }) => ({ id, name, text: text ?? (of ? content.all().find((it) => it.id === of)?.text : undefined) ?? '', words: [name, ...also] })))
