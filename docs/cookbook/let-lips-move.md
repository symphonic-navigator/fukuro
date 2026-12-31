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

**A conversation page of your own**

1. Copy the page: [replace-a-page.md](replace-a-page.md).
2. Put `<Speaker id={speaker.id} />` where the face belongs. It is as wide as its place. `<Face id={speaker.id} framed />` is the still portrait.

## Check

```sh
npx vitest run packages/body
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
- Figures that are neither made of one body nor have `speak` only do the movement for talking.
- The teeth and the inside of the mouth of the one body are drawn on the skin. The mouth has no cut.
