# Change the portrait studio: expressions, camera, lamp, backgrounds

Whoever has no painted portrait gets a **default portrait**: a photo of the head of their own figure. In the **portrait studio** the player chooses expression, camera, lamp and background. Use this to add an expression or a color, to change what is usual, or to give somebody in a scene a photo of your choice.

Nothing is baked. Scenes and saves hold only the wishes, and the photo is taken anew when hair, clothes or age change.

## Files

| File | What to do there |
|---|---|
| `packages/body/src/expression.ts` | An expression: a line in `EXPRESSIONS`. A new muscle: a function in `MOVES` |
| `packages/portraits/src/portrait.ts` | How far camera and lamp go, and where they usually stand |
| `packages/portraits/src/looks.ts` | `expressionNow`: which expression comes by itself |
| `apps/studio/src/gui/PhotoStudio.tsx` | The colors to choose from: `BACKS`, `FADES`, `LAMPS` |
| `apps/studio/src/faces.ts` | What of a look can be seen on a photo |
| `packages/render/src/face.ts`, `photo.ts` | The camera and the lamp, which speaking faces share, and `FACES` |

## Steps

1. **A photo for somebody in a scene.** Write the wishes under `portrait`. All of them can be missing. Below 0, `tilt` looks up from below, which makes people mighty; above 0 it looks down on them. `around` is like a clock around the face, in degrees from the top. `behind` goes from 0, the lamp beside the camera, to 170, behind the head:

   ```yaml
   portrait:
     expression: grim
     turn: -30
     tilt: -14
     zoom: 1.2
     light: { around: -90, behind: 80, color: "#ff6a2a" }
     back: { color: "#5a1018", to: "#000000", way: down }
   ```
2. **An expression** is one line. It appears in the studio and in the look of every figure by itself:

   <!-- from: packages/body/src/expression.ts -->
   ```ts
   { id: 'worried', name: 'Worried', moves: { browsUpInner: 1.15, browsIn: 0.25, eyesWide: 0.5, cornersDown: 0.75, cornersOut: 0.5, lowerLipDown: 0.4 }, drawn: { slant: -0.05, forehead: 0.45, frown: 0.3 } },
   ```
   `moves` are muscles, 1 at full strength, up to 1.3. `[left, right]` makes one side different; `eyesWide` is always one number. `drawn` is what no point can do because it is painted on the skin: lids, creases, the gaze, and `open: [up, down, wide]` for the lips, in millimeters, `wide` up to 30.
3. **One that comes by itself**, such as the hurt face at half of the hit points, stands here:

   <!-- from: packages/portraits/src/looks.ts -->
   ```ts
   export const expressionNow = ({ expression = 'calm' }: DefaultPortrait, { health, mood }: Condition): string => (lookNamed('wounded')!.when!({ health }) ? HURT : mood ?? expression)
   ```
   Fill in what it needs to know in `pictureFrom` in `apps/studio/src/studio.ts`, and name there which photo will soon be wanted, as `next`.
4. **A color** for the lamp or the background is one entry in its list. The first lamp is the neutral one:

   <!-- from: apps/studio/src/gui/PhotoStudio.tsx -->
   ```ts
   const LAMPS = [LIGHT, '#ffc27a', '#ff6a2a', '#ff3a4a', '#d05aff', '#6a7aff', '#6ad0ff', '#7affa0'] as const
   ```
5. **How far the camera goes**, and what is usual. Wishes that are as usual are not saved, so a new `usual` changes all who never touched it:

   <!-- from: packages/portraits/src/portrait.ts -->
   ```ts
   export const TILT = { least: -30, most: 30, step: 2, usual: 0 } as const
   ```
6. **Something new that a photo shows**, such as a scar: add the field of the look to `SEEN` in `faces.ts`. Without it, two people with different scars share a photo.
7. If the same wishes now give another picture, because you changed the camera, the lamp, a muscle or the skin: raise `FACES` in `photo.ts` by one. Browsers keep photos.

## Check

- `npx vitest run packages/body packages/portraits apps/studio/test/faces.test.ts` passes.
- Look at an expression on both bodies, large and as small as in the party bar. With `pnpm dev` running, open:

  ```
  /sheet.html?size=480&wide=0.75&gl#[[{"look":{"asset":"figure.person-man","expression":"worried","calm":true},"face":true,"high":0.12}]]
  ```
- In the Studio: "The festival green", **Make the hero**, page **Portrait**. While playing: **Hero**, then **Portrait studio**. Drag the photo to turn the head and tilt the camera, turn the wheel to come closer.

## Pitfalls

- Ids of expressions are in scenes and saves. Never rename them. An unknown one is a calm face.
- Calm stays the first one.
- The mouth is painted and has no jaw. It can part, but not open wide or speak.
- Only people from the one body have a photo. Creatures with other models are photographed without wishes ([add-a-creature-model.md](add-a-creature-model.md)), or have a painted portrait.
- The files of the body are not in the repository. Without them a figure built by code sits for the photo, and it has no expressions.
