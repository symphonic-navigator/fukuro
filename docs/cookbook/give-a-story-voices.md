# Add a voice to a story

Use this when the lines of a dialogue shall be heard and not only read, or when somebody shall call out in a fight.

## Files

| File | What you do there |
|---|---|
| `assets/heroes/files/line-<ID>.mp3` | One recording per line. `<ID>` is the permanent ID of the text, such as `not-from-me~2xk9ds` |
| `assets/heroes/files/<voice>-<moment>-<take>.mp3` | Calls in a fight: `start`, `move`, `strike`, `hurt`, `won`, `down`, takes 1 to 4 |
| `content/creatures/<name>.yaml`, `content/heroes/<name>.yaml` | `voice` says who has which voice in a fight. Dialogues need nothing here |

The folder is not in the repository. Whatever is missing stays silent, and the text stands as long as it takes to read it.

## Steps

1. Give every line its ID: `pnpm story stamp stories/<name>`.
2. List what has to be spoken, by speaker. What is told (`voice: narrator`) stands under "Narrator". The answers of the player are not in the list: they are read, not heard.

   ```sh
   pnpm story lines stories/<name>
   pnpm story lines stories/<name> --missing --json   # for a program that makes the recordings
   ```

3. Record each voice in one go, one file per line. Cut the silence off both ends, bring all of them to the same loudness, and use mono:

   ```sh
   ffmpeg -i raw.wav -af "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-18:TP=-2" -ac 1 -b:a 64k "assets/heroes/files/line-<ID>.mp3"
   ```

4. For calls in a fight give the creature a voice in its `look`:

   <!-- from: packages/rules-data/content/creatures/dire-rat.yaml -->
   ```yaml
   look: { asset: figure.rat, kind: rat, size: 0.42, fur: "#54483e", voice: rat, steps: paws }
   ```

   A person has it in `looks`, in the scene or as a ready-made hero: `looks: { voice: brana }`.

## Check

```sh
pnpm story lines stories/<name> --missing     # empty when everything is there
npx vitest run apps/studio/test/teller.test.ts
pnpm dev                                      # open the scene, press Play, talk to somebody
```

## Pitfalls

- A line keeps its recording when you move it, and also when you change its text. After a change of the text record it again.
- A line with `<name>` or `<she/he/they>` in it changes with the hero, and there is only one recording per line. `pnpm story lines` marks them. Put the name into a line of its own that stays silent, or into an option.
- One voice speaks at a time. A choice of the player cuts off whoever is speaking.
- Restart `pnpm dev` after you add files: the list of files is made when it starts.
- Whoever has a model with a clip for `talk` moves while they speak ([recipe](add-a-creature-model.md)). All others stand still.
- Before you publish recordings from a service, read its terms.
