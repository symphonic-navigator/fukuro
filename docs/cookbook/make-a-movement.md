# Make a movement: walk, strike, curtsy, swing a tail

Use this when somebody shall walk, stand, strike or cast in another way, when somebody has written notes to a movement, or when figures get wings or a tail.

How it works:

- A movement is **one text file**. It says where the hands are, how far the chest leans, where the feet go, in centimeters and degrees. It says nothing about bones, so it fits everybody with the same body, tall or small.
- `0s 12, 0.5s 30` are **keys**: 12 at the beginning, 30 after half a second, and a soft curve between them. One number alone holds all the time.
- Numbers are those of the plain woman of 1.70 m. Hands are counted from the ground below the hips, and the chest carries them along. Feet are counted from where they stand.
- Somebody who sits down on the ground has hips about 80 cm lower. Kneeling takes about 45 cm.
- **Recorded** ones have a line `recording:` with the name of a clip in the file of the body. Their keys are corrections on top: 0 leaves it as it is.
- A **copy** has a line `follows:`. It contains only what is different. Everything else comes from its original, also later.
- Files in the folder `movements` of the engine are for every game, those in the folder of a game only for that one. If both have the same name, the game's own goes first.

## Files

| File | What you do there |
|---|---|
| `movements/<name>.yaml` | A movement |
| `movements/uses.yaml` | Who uses which one, and for what |
| `packages/movement/src/channels.ts` | `PARTS`: every part and number there is, with least, most and usual |
| `assets/heroes/src/extras.ts` | `WING_KINDS`, `TAIL_KINDS`, `EAR_KINDS`: wings, tails and animal ears, made by code |
| `apps/studio/src/workshop.ts`, `apps/studio/src/ui/Movements.tsx` | The page **Movements** of the Studio |

## Steps

**In the Studio.** `pnpm dev`, then **Movements** in the bar at the top.

1. Choose one on the left and who does it above the picture. Space plays and stops, the arrow keys go one frame, ½ to ⅒ make it slower.
2. Stop where something is wrong. Pull at a light point (hands, feet, hips), or change a number on the right. That makes a key at this moment. Keys can be moved in the timeline. **Before** shows how it was, as a pale figure.
3. **Notes** say what is wrong, at that moment and for that part. **Copy for Claude** copies open notes and changes as text.
4. **Duplicate** makes a copy: one that follows or one on its own, with a tail or wings, for this game or for every game.
5. **Figures** says who uses it: everybody, every woman or man, or one person by name.
6. **Save** writes the files. Until then the game moves as before, and the changes wait in the browser.

**By hand, or as an agent.**

1. Read what is there, with its notes and the moments of its keys. Then look at it:

   ```sh
   pnpm movement                       # all of them
   pnpm movement walk
   pnpm movement walk walk.jpg --count=8 --turns=0,90
   ```

2. Change the file. Hands come a little later than the chest, and the chest later than the hips. Nothing alive moves in one block.

   <!-- from: movements/curtsy.yaml -->
   ```yaml
   chest:
     lean: 0s 9.1, 0.575s 11.5, 1.575s -1.7, 1.6s -1.7
   ```

3. Look again, from the front and from the side, on both bodies: `--on=woman,man`. Then put `done: true` to the note:

   ```yaml
   notes:
     - { at: 0.8, part: right-hand, by: me, text: "The elbow is stiff here", done: true }
   ```

**A recording with corrections.** `hits` is the moment when a blow lands.

<!-- from: movements/sword-swing.yaml -->
```yaml
name: Sword swing
recording: swing
seconds: 2.833
marks:
  - { at: 1.2, name: hits }
```

**A copy for somebody with a tail.** The walk is that of the original, and only the tail is told something:

```yaml
name: Walk with a tail
follows: walk
needs: [tail]
keys:
  tail:
    swing: 0s 20, 0.337s -20, 0.674s 20
    lift: 0.5
```

`needs` is what a figure should have for it. Whoever has no tail does the rest. Tails and wings that nobody tells anything move by themselves, so most movements need no copy.

**Who uses it.** In `movements/uses.yaml`. A name goes before a kind, and that before everybody:

```yaml
everybody: { walk: walk }
figure.person-man: { idle: look-around }
Mira: { walk: walk-with-a-tail }
```

The words are `idle`, `walk`, `run`, `talk`, `crouch`, `sneak`, `swing`, `shoot`, `cast`, `hurt`, `dodge`. For one figure in one scene there is `moves` in its looks, and wings and a tail stand there too:

```yaml
looks: { figure: figure.person-woman, moves: 'idle look-around, walk walk-with-a-tail', tail: cat, tailColor: '#2a2320', wings: feather }
```

**Sneaking.** `crouch` is for whoever stands on tiptoe, `sneak` for whoever walks so. Nobody has a recording of them, so everybody takes `movements/crouch.yaml` and `movements/sneak.yaml`, unless `uses.yaml` says otherwise. A game changes them for everybody with files of the same name in its own folder. Figures that take no movements, such as a wolf, are drawn lower while they sneak.

**Another kind of tail, wings or ears.** Add an id and a name to the list in `assets/heroes/src/extras.ts`, and draw it in `tailOn`, `wingsOn` or `ear`. For ears a line of numbers in `EAR_FORMS` is often enough: how high and wide, how far they fold, how long the tufts are. The bones are called `Tail0` to `Tail7`, `WingLeft` and `WingRight`, `EarLeft` and `EarRight`. The Studio offers it, and [a people](add-a-people.md) can offer it to players. Ears turn and flick by themselves (`earsAlone` in `packages/movement/src/extras.ts`).

**Once, in a story.** Nobody has to use a movement all the time. A line of a dialogue has `gesture: curtsy` ([add-a-dialogue.md](add-a-dialogue.md)), a sequence has `await stage.move('character.miller', 'curtsy')` ([show-a-sequence.md](show-a-sequence.md)). Of a movement that repeats this shows one round. Let it begin and end near an ordinary standing pose; the figure glides over at both ends.

**Stay in it.** Somebody sits down, and stays there while others talk. Two marks say between which moments: `stays` and `rises`. That part is shown again and again, and the rest when they get up. Let all keys be the same at both marks, or it jerks. Without marks they stay as they are at the end. Their hands are empty meanwhile: weapon and shield go out of sight on the way down and are back when they get up. A story asks for it with the effect `stay-in`: [show-a-sequence.md](show-a-sequence.md).

```yaml
name: Sit on the ground
seconds: 12
marks:
  - { at: 3, name: stays }
  - { at: 10, name: rises }
```

**Another part or number.** Add a row to `PARTS` in `packages/movement/src/channels.ts`: word, name, unit, least, most, usual. Let `solve.ts` or `extras.ts` do something with it. Files, sliders and the timeline know it from then on.

## Check

```sh
npx vitest run packages/movement apps/studio/test/workshop.test.ts   # in a game: pnpm check
pnpm movement <name> look.jpg
```

`pnpm movement` says what is wrong: a word nobody knows, keys that are not in order, somebody to follow who is not there.

## Pitfalls

- Pictures need `assets/heroes/files/person.body` and Playwright. Without the file, figures made by code stand there, and they do not take movements.
- The first and the last key of a movement that repeats have to be the same, or it jerks.
- A foot that stands must not slide. Feet go back as fast as the body goes forward; the speed of a walk is measured from that, so change the feet and it stays right.
- Do not repeat in a copy what is as in the original. It would no longer go along.
- A movement for every game cannot follow one that only a game has.
- Only figures shaped by sliders take movements (`figure.person-woman`, `figure.person-man`). Others have clips of their own: [add-a-creature-model.md](add-a-creature-model.md).
