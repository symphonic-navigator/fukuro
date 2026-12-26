# Cookbook for agents

One recipe per thing you can add to Fukuro. Find the recipe, follow it from top to bottom, run its checks. You should not have to read the engine first.

| You want to | Recipe |
|---|---|
| Add, drop, merge or replace a skill, also with code of its own | [add-a-skill.md](add-a-skill.md) |
| Ask for a skill check from a dialogue, a quest or a handler | [ask-for-a-skill-check.md](ask-for-a-skill-check.md) |
| Hide something that the heroes have to find | [hide-something.md](hide-something.md) |
| Draw a new symbol for a skill, spell or condition | [add-a-symbol.md](add-a-symbol.md) |
| Add a part to the interface library | [add-a-ui-component.md](add-a-ui-component.md) |
| Add a page to the book of a hero | [add-a-hero-page.md](add-a-hero-page.md) |
| Show a roll of the d20 as a painted die | [show-a-roll.md](show-a-roll.md) |
| Let another service paint portraits, or add a model | [add-a-portrait-painter.md](add-a-portrait-painter.md) |
| Add a look (wounded, older) or a style for portraits | [add-a-portrait-look.md](add-a-portrait-look.md) |
| Give a controller button something to do | [add-a-controller-button.md](add-a-controller-button.md) |
| Add a weapon, item, feature, spell, class, archetype, monster, path or handler | no recipe yet: [the authoring guide](../authoring/README.md) |

Every stat, tag, rule, moment and handler: [the reference](../authoring/reference.md).

## The rule: agentic first

Whoever adds a place where Fukuro can be extended adds its recipe in the same pull request. An extension point without a recipe is not finished. Whoever changes one updates the recipe.

## What a recipe looks like

One file, named after what the reader wants to do. About one page. These headings, in this order:

1. `# Add a …`, and one sentence that says when to use it.
2. `## Files`: a table of the files to touch and what happens there.
3. `## Steps`: numbered, with complete code to copy.
4. `## Check`: the exact commands and what they should say.
5. `## Pitfalls`: only mistakes that really happen.

Leave out history, and reasons that don't change what the reader does.

`packages/rules-data/test/cookbook.test.ts` keeps the recipes honest:

- Every recipe has these headings and a line in the table above.
- YAML blocks that begin with `id:` have to be valid content.
- A code block with a line `<!-- from: path/to/file.ts -->` directly above it has to be in that file word for word. So write a small working example with a test, and quote it.
- Links to files have to lead somewhere.
