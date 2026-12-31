# Let lips move while somebody speaks

Use this when you want to know why lips move as they do, when a language or a word looks wrong on the lips, or when a figure of your own shall speak with its mouth.

For people made of [one body](shape-people-from-one-body.md) you need to do nothing: whoever has a [recording](give-a-story-voices.md) moves the lips to it. The game listens to the recording when it begins, and the text of the line says which sounds to look for. There is no file with times or marks, so a new recording or a new text needs no second step. In a conversation the figure itself sits where the portrait was: it looks at the player, and its mouth moves while it is heard.

## Files

| File | What you do there |
|---|---|
| `packages/body/src/speech.ts` | `KINDS`: the sounds, and the mouth for each. `WORDS` and `LETTERS`: which sounds a text has. `speakingFace`: which muscles a mouth uses |
| `packages/body/src/expression.ts` | `MOVES`: the muscles themselves |
| `packages/render/src/catalog.ts` | `Figure.speak`: what a figure needs so that its mouth can speak |
| `apps/studio/src/gui/SpeakingFace.tsx` | The face in a conversation. `sittingFor` in `studio.ts` says who has one |
| `packages/render/src/booth.ts`, `face.ts` | How it is drawn and how the head moves. Photos use the same camera and lamp, so one can take the place of the other |
| `assets/heroes/tools/open-mouth.ts` | Gives a head from a file a mouth that opens: cuts the lips, adds teeth, gums and a tongue, and the targets to move them |
| `packages/render/src/speaking-model.ts` | `speakWith`: moves the targets of any model. `strengths`: how much of each target a mouth is |
| `packages/body/test/speech.test.ts` | The proof. Its recordings are made of tones, so they need no files |

## Steps

**A word that looks wrong**

1. Open **Voices** in the Studio and listen to the line. The face of whoever says it is shown close up.
2. See which sounds were found:

   ```sh
   node -e "import('./packages/body/src/index.ts').then(({ soundsIn }) => console.log(soundsIn('Five beers.').map((it) => it.sound).join(' ')))"
   ```

3. Is it one word that is written unlike it is spoken? Add it to `WORDS`. Is it a rule of the language? Add the letters to `LETTERS`, longer ones before shorter ones. Only what one can see counts: B and P are the same mouth, and so are F and V.
4. Add the word to the table in the test.

**A figure of your own**

Give the `Figure` that `build` returns a function `speak(mouth, much)`. It is called before each picture while somebody speaks, and a few times after that until `much` is 0.

```ts
speak(mouth, much) {
  jaw.rotation.x = mouth.open * much * 0.3
}
```

| | |
|---|---|
| `open` | How far the jaw is down, 0 to 1 |
| `wide` | -1: lips forward and round, as in "who". 1: drawn apart, as in "see" |
| `shut` | 1: the lips are on each other, as in "mum" |
| `bite` | 1: the lower lip is at the upper teeth, as in "five" |

At `much` 0 the face has to be again what it was.

**A head from a file**

A model speaks if it has morph targets with the usual names: `jawOpen` at least, and `mouthUpperUp`, `mouthLowerDown`, `mouthPucker`, `mouthStretch`, `mouthPress` and `mouthRollLower`. Halves such as `mouthStretchLeft` are fine too. Many heads that are sold for games have them. Then one line in the `build` of the figure is enough:

```ts
const speak = speakWith(model)          // null: the model has no jawOpen
if (speak) figure.speak = speak
```

A scanned or made head is mostly one closed skin without any of it. Make them:

1. Write down where things are on the surface, in the units of the file, x to the figure's left, y up, z to the front:

   ```json
   {
     "metres_per_unit": 0.333,
     "lips_corner_to_corner": [[-0.056, -0.061, 0.242], [-0.003, -0.059, 0.273], [0.064, -0.06, 0.238]],
     "chin": [0.004, -0.158, 0.232],
     "eyes_right_left": [[-0.094, 0.142, 0.221], [0.097, 0.143, 0.221]],
     "nose_tip": [0, 0.021, 0.318]
   }
   ```

   The points of the lips lie in the groove between them, from the figure's right corner to the left one. Five to eleven are good. The tool finds the deepest line near them by itself.
2. Run it in `assets/heroes`:

   ```sh
   node tools/open-mouth.ts head.glb head.json head-speaks.glb
   ```

   The pictures stay as they are, but for the relief at the lips: where two lips touch it is often broken, and becomes even.
3. The file has a second mesh now, `mouth`. It hangs on the head. If you give the head bones, bind all of `mouth` to the bone of the head, and keep the targets of both meshes. `speakWith` takes the model that has both in it.
4. Look at it with the mouth wide open, round, and shut, from the front and from the side.

**A conversation page of your own**

1. Copy the page: [replace-a-page.md](replace-a-page.md).
2. Put `<Speaker id={speaker.id} />` where the face belongs. It is as wide as its place. `<Face id={speaker.id} framed />` is the still portrait.

## Check

```sh
npx vitest run packages/body packages/render/test/speaking-model.test.ts assets/heroes/test/open-mouth.test.ts
pnpm dev      # Voices: listen to a line. Then the tavern: press Play and talk to Hedda
```

## Pitfalls

- Pass the text of the line to `playFile`. Without it only the ear is left: the mouth opens and shuts, but it does not know an M from a pause.
- A text that cannot be what is said, because it is much too long or too short, is left out by itself. A wrong text of the right length is not noticed: record the line again after you change its text.
- Lines without a recording, and games with the voices turned off, move no lips.
- A painted portrait stays as it is. So do the photos of creatures without a face of their own from the one body.
- The face costs a second small picture, thirty times a second. The quality Frugal shows a photo instead, and the line **Faces in conversations** on the page Quality turns it on and off.
- There is one booth for all large figures. Two moving faces at the same time are not possible.
- Only whoever is heard moves the lips. When the hero speaks, the other one listens.
- Figures that are neither made of one body nor have a `speak` only do the movement for talking.
- `open-mouth.ts` takes a head that is one mesh with one material, with its mouth shut and its lips touching. A head with an open mouth, or with a beard of loose strands over the lips, needs a program for modelling.
- Is there a grey or black patch at the open lips? Then the relief is broken farther away from the line: raise `wide` of `calmRelief`.
- The teeth and the inside of the mouth of the one body are drawn on the skin. The mouth has no cut.
