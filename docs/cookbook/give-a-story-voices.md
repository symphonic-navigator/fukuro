# Add a voice to a story

Use this when the lines of a dialogue shall be heard and not only read, when the hero of the player shall have a voice, or when you want to know what is still to be recorded.

Nobody keeps a list of lines by hand. It comes from the stories, so it grows with them. **Voices** in the Studio shows it, `pnpm story lines` prints it.

## Files

| File | What you do there |
|---|---|
| `assets/heroes/files/line-<ID>.mp3` | One recording per line. `<ID>` is the permanent ID of the text, such as `not-from-me~2xk9ds` |
| `assets/heroes/files/line-<ID>.<hero voice>.mp3` | The same for what the hero says, once for each voice, such as `line-why-me~4ab1cd.hero-woman.mp3` |
| `sounds/voices.yaml` | Who speaks for whom, and which voices the hero of the player can have |
| `sounds/spoken.yaml` | What each recording says. `pnpm story recorded` writes it, nobody else |
| `assets/heroes/files/<voice>-<moment>-<take>.mp3` | Calls in a fight: `start`, `move`, `strike`, `hurt`, `won`, `down`, takes 1 to 4. `burnt`, for who [burns in lava](let-somebody-burn-in-a-cartoon.md): without it they call `down` |
| `content/creatures/<name>.yaml`, `content/heroes/<name>.yaml` | `voice` says who has which voice in a fight. Dialogues need nothing here |

The folder `files` is not in the repository, `sounds/*.yaml` is. Whatever is missing stays silent, and the text stands as long as it takes to read it.

## Steps

1. Give every line its ID: `pnpm story stamp stories/<name>`.
2. Say who speaks for whom, in `sounds/voices.yaml` of the game. Everything in it can be left out:

   ```yaml
   hero:
     hero-woman: { for: she, voice: Kerry, note: Dry and calm. }
     hero-man: { for: he, voice: Rowan }
   cast:
     narrator: { voice: Darren, id: 9TYDukkU, note: Close to the ear. }
     character.hedda: { voice: Ida }
   ```

   With voices under `hero` the answers of the player are heard too, and the list has every one of them once per voice. The pronoun chooses the voice, unless the player has picked one in the editor. A hero without a pronoun, such as the one you try the game with, has the first voice. `voice`, `id` and `note` are for whoever makes the recordings.

3. Look which answers are said at all. In a conversation with a person an answer is speech, at a thing (`thing: true`) it is a deed. Where that is wrong, say so on the option:

   ```yaml
   options:
     - { id: bow~4ab1ce, text: Bow., aloud: false, to: end }
   ```

4. List what has to be spoken:

   ```sh
   pnpm story lines --sum                      # by speaker: lines, recorded, changed, letters to record
   pnpm story lines stories/<name> --missing   # what is to be recorded, changed lines included
   pnpm story lines --of character.hedda       # one speaker; also narrator, main, hero-woman
   pnpm -s story lines --missing --json        # for a program: { speakers, lines }
   ```

   What the narrator tells when a companion rolls for the hero ([`steps-in`](ask-for-a-skill-check.md)) is on the list too, once for all stories.

   `state` of a line is `recorded`, `changed` (the text was another one when it was recorded, `said` is the old one) or `missing`. `recording` is the name of the file without `.mp3`.

5. Record each voice in one go, one file per line. Cut the silence off both ends, bring all of them to the same loudness, and use mono:

   ```sh
   ffmpeg -i raw.wav -af "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-18:TP=-2" -ac 1 -b:a 64k "assets/heroes/files/line-<ID>.mp3"
   ```

6. Note what the new files say:

   ```sh
   pnpm story recorded
   ```

   Commit `sounds/spoken.yaml`. From now on a line whose text changes is `changed`, on every computer, also where the recordings do not lie. If you only corrected a comma and the old recording still fits: `pnpm story recorded --fits <ID>,<ID>`.

7. For calls in a fight give the creature a voice in its `look`:

   <!-- from: packages/rules-data/content/creatures/dire-rat.yaml -->
   ```yaml
   look: { asset: figure.rat, kind: rat, size: 0.42, fur: "#54483e", voice: rat, steps: paws }
   ```

   A person has it in `looks`, in the scene or as a ready-made hero: `looks: { voice: brana }`.

## Check

```sh
pnpm story lines stories/<name> --missing     # empty when everything is there
npx vitest run apps/studio/test/teller.test.ts
pnpm dev                                      # Voices: listen to each line. Then open the scene, press Play, talk to somebody
```

## Pitfalls

- A line keeps its recording when you move it, and also when you change its text. Then it is `changed`: record it again, or say that it fits.
- Run `pnpm story recorded` right after you add files. Run it after the text was changed, and the note says the new text belongs to the old recording if that file was never noted.
- A line with `<name>` or `<she/he/they>` in it changes with the hero, and there is only one recording per line. `pnpm story lines` marks them. Say "you" instead. An answer with `<name>` in it stays silent.
- One voice speaks at a time. A choice of the player cuts off whoever is speaking. If the answer is recorded, it is heard first, and what follows waits for it.
- An answer that a script or `reword` says in other words stays silent.
- Without a recording for the voice of the hero, `line-<ID>.mp3` is played if it is there.
- In a finished game the lines lie in bundles of a few hundred kilobytes. You need not do anything for it, but do not look for single files in `player/files`. Short sounds do the same.
- Restart `pnpm dev` after you add files: the list of files is made when it starts.
- Whoever has a model with a clip for `talk` moves while they speak ([recipe](add-a-creature-model.md)). All others stand still. People made of one body move their lips too: [let-lips-move.md](let-lips-move.md).
- Before you publish recordings from a service, read its terms.
