# Add a panel to the interface

Use this when a game wants to show something of its own over the picture: the life of a boss, a compass, a counter. For a part that every game could use, take [add-a-ui-component.md](add-a-ui-component.md).

## Files

| File | What you do there |
|---|---|
| `code/panels/<name>.tsx` in the folder of the game | The panel, a React component, and its styles |
| `code/index.ts` | Lists it in `panels`, and adds the styles to `css`: [add-game-code.md](add-game-code.md) |

## Steps

1. Begin the file with this line, so that the tags become elements of the React of the engine:

   <!-- from: code/panels/boss-bar.tsx -->
   ```tsx
   /** @jsxImportSource @fukuro/game */
   ```

2. Write the panel. `place` is `top`, `left`, `right`, `bottom`, `middle` or `full`; `during` is `calm`, `fight` or `talk`, and without it the panel is always there. Give back `null` when there is nothing to show.

   <!-- from: code/panels/boss-bar.tsx -->
   ```tsx
   export const BOSS_BAR = definePanel({
     name: 'boss-bar',
     doc: 'The name and the life of whoever has the key "boss" in a scene.',
     place: 'top',
     during: 'fight',
     show({ game }) {
       const boss = personIn(game, 'boss')
       if (!boss?.up) return null
   ```

3. It gets `game` (people, round, whose turn it is, hour, `state('state.gate-open')`), `change` and `every`:

   - `change([{ set: 'state.gate-open', to: true }])` changes the game with [effects of the story](../authoring/story.md). It gives back `null`, or a sentence that says why not.
   - `every((dt) => …)` is the clock of the program, for things that move. Call it in `useEffect` and give back what it gives you.

4. Styles are a text, with names of their own. The colors and fonts of the interface are there as variables: `--ui-panel`, `--ui-line`, `--ui-ink`, `--ui-dim`, `--ui-good`, `--ui-hot`, `--ui-title`, `--ui-text`.

## Check

```sh
pnpm typecheck
pnpm dev    # press Play or Fight in a scene that has what the panel shows
```

In "The burning hall" the bar of the boss is at the top as soon as the fight begins.

## Pitfalls

- The classes of Tailwind do not work here. Write `css`.
- A panel of `place: full` lets all clicks through. Give a button in it `pointer-events: auto`.
- Do not use `requestAnimationFrame` or `setInterval`: they go on while the game is in a pause.
- Panels are hidden while a [sequence](show-a-sequence.md) plays.
