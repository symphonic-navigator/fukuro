# Add code of your own to a game

Use this first when a game needs something the engine does not have for the eyes and ears: a shader, a show, a part of the interface, a look for the whole picture, a title screen or credits. It sets up the folder `code`. What decides something goes into [`scripts`](write-a-script.md). The Studio runs it, and the runtime of finished games takes the same folder.

## Files

| File | What you do there |
|---|---|
| `code/index.ts` in the folder of the game | Says what the code brings. `index.tsx` works too |
| `code/shows/`, `code/looks/`, … | One file for each thing. The names of the folders are up to you |
| `code/files/` | Pictures, sounds and data the code reads |
| `package.json` | The link to `@fukuro/game`: [start-a-game.md](start-a-game.md) |

## Steps

1. Decide what you need:

   | You want | Part | Recipe |
   |---|---|---|
   | Light, fire, sound, camera, to music or in a fight | `shows` | [add-a-show.md](add-a-show.md) |
   | Something of the interface over the picture | `panels` | [add-a-panel.md](add-a-panel.md) |
   | Its own page in the book, or in the place of ours | `parts` | [replace-a-page.md](replace-a-page.md), [add-a-page-to-a-game.md](add-a-page-to-a-game.md) |
   | One more line on a page of ours | `lines` | [add-a-line-to-a-page.md](add-a-line-to-a-page.md) |
   | Another look for the whole picture | `looks` | [add-a-look.md](add-a-look.md) |
   | Moss, runes or slime on the ground | `grounds` | [paint-the-ground.md](paint-the-ground.md) |
   | Title, intro, credits, game over | `screens` | [add-a-screen.md](add-a-screen.md) |
   | A say in what an enemy does | `fights` | [add-a-fight-script.md](add-a-fight-script.md) |
   | A thing to put down, with its own shader | `assets` | Step 3 |
   | Furniture or a house from a model file | `assets` | [add-an-asset.md](add-an-asset.md) |
   | A whole place: a village, a ship | `assets` | [design-a-place.md](design-a-place.md) |

2. Write `code/index.ts` with a default export. Every part may be left out:

   <!-- from: code/index.ts -->
   ```ts
   export default defineCode((engine) => ({
     assets: [firePillar],
     shows: [fireShow(engine), SLOW_TURN, DRAFTY_HOUSE],
     looks: [OLD_FILM],
     fights: [DUEL],
     panels: [BOSS_BAR],
     screens: [TITLE, CREDITS],
   ```

3. An asset is what the engine uses itself: an `id`, a `name`, a `group`, what it `blocks`, and `build()`, which gives back a three.js object. `tags` are words to find it by. Then it stands in the palette of the Studio, with a picture. A material that glows by a shader:

   <!-- from: code/assets/fire-pillar.ts -->
   ```ts
   const coals = new MeshBasicNodeMaterial()
   const glow = mx_noise_float(vec3(positionLocal.xz.mul(9), time.mul(0.5))).mul(0.5).add(0.5)
   coals.colorNode = mix(vec3(0.05, 0.015, 0.01), vec3(1, 0.22, 0.03), glow.pow(float(3)))
   ```

4. Import three.js, its shader language and React from the engine:

   | From | What |
   |---|---|
   | `@fukuro/game` | `defineCode`, `defineShow`, `definePanel`, `defineLook`, `defineGroundPaint`, `defineScreen`, `definePart`, `defineLine`, `defineFightScript`, `personIn`, all types |
   | `@fukuro/game/three` | three.js |
   | `@fukuro/game/tsl` | The shader language of three.js |
   | `@fukuro/game/land` | Noise, textures that repeat, rain: [design-a-place.md](design-a-place.md). `figureGlow` for creatures drawn in code, see below |
   | `@fukuro/game/figures` | Figures from model files of the game: [bring-a-model-into-a-game.md](bring-a-model-into-a-game.md), and like a photograph: [bring-people-that-look-real.md](bring-people-that-look-real.md) |
   | `@fukuro/game/things` | Things from model files of the game, and what the material of a thing needs: [add-an-asset.md](add-an-asset.md) |
   | `@fukuro/game/ui` | What pages are made of: frames, buttons, rows, portraits |
   | `@fukuro/game/react` | `useState`, `useEffect` and the others |

5. Files lie in `code/files`. `engine.has('rain.png')` says whether one is there, `await engine.file('rain.png')` gives its bytes. In a show, `stage.sound('bell.mp3')` plays one.

## Check

```sh
pnpm typecheck
npx vitest run apps/studio/test/code.test.ts apps/studio/test/story.test.ts   # in a game: pnpm check
pnpm dev    # changes to the code show at once
```

`pnpm check` runs the code once and says which names in scenes and screens lead nowhere.

## Pitfalls

- Never import `three` or `react` directly. A second copy does not work together with that of the engine.
- No `fetch`, `localStorage`, workers or addresses on the network: finished games may run where there are none. Everything comes through `engine` and through what a part is given.
- Nothing may happen while the file is being loaded, except for making constants. The check runs it without a browser, so there is no `document` and no `window`.
- Shaders are written in the shader language of three.js, not as text in GLSL or WGSL. Then they work on both kinds of graphics.
- Code cannot change the rules or the state, except with effects of the story in a panel. A fight script only says what somebody wants; whether it is possible, the rules decide.
- A creature drawn in code gets only the lamps and the mood of the scene, not the light of the landscape that all other figures have. Under one strong color, such as the red of a lava cave, its own colors are lost. Give its material `material.emissiveNode = figureGlow(vertexColor().rgb)`, or the color it has instead of `vertexColor()`. `figureGlow` comes from `@fukuro/game/land`, `vertexColor` from `@fukuro/game/tsl`.
