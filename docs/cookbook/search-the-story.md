# Search the story

Use this to find quests, dialogues, people, things and states by what they are about, in any language. Before you write new content, look for what is already there. If you know the exact words or the ID, use `rg`.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | Write summaries that say what happens; they are what is found |
| `.shiori/vectors/` | Nothing by hand. Commit what `shiori sync` changes |
| `.shiori/eval.toml` | Add a question that should find your content |
| `.shiori/config.toml`, `.shiori/chunkers/story.py` | Only if other files should be searched |

## Steps

1. Is [Shiori](https://github.com/symphonic-navigator/shiori) there? If `shiori --version` fails, install it. The commit is pinned until there is a release:

   ```sh
   uv tool install git+https://github.com/symphonic-navigator/shiori@def04722b503a7d3126ae381305d8fb8ce59653c
   ```

   It needs a provider for the questions: `TENSORX_API_KEY` or `NANOGPT_API_KEY`, or in a cloud environment a network secret with `SHIORI_AUTH=proxy` and `SHIORI_PROVIDER`. `shiori doctor` says what is missing.

2. Ask in a whole phrase:

   ```sh
   shiori search "Can we get rid of the vermin without violence?" --top 3
   ```

   A hit shows file, line and ID, such as `dialogue.cellar-door/they-look-at-you~10qi3f`: the definition, then the node. `--path stories/tavern` narrows, `--full` shows everything, `--json` is for programs.

3. Follow the ID: `pnpm story why <id> <folder>` shows everything that changes it or asks for it.

4. After you changed a story, stamp it first, then bring the vectors up to date and commit both:

   ```sh
   pnpm story stamp stories/tavern
   shiori sync
   git add stories .shiori
   ```

**In the repository of a game:** copy `.shiori/config.toml`, `.shiori/chunkers/`, `.shiori/.gitignore` and `.shiori/.gitattributes`, write an `eval.toml` of its own, and run `shiori sync`. The paths fit as long as the stories are in `stories/`.

## Check

```sh
shiori check     # ends with "All vectors are up to date"
shiori eval      # the expected hits are among the first three
```

## Pitfalls

- Nothing fits: all scores are low or close together. Rephrase once, then take it as "not there".
- Something is not found although it is there: `shiori chunk <file>` shows the text that is compared. Usually the `summary` is missing or says too little. Mend the summary, not the question.
- Keep `summary`, `text` and `journal` on one line. The chunker reads lines and refuses `|` and `>`.
- Playthroughs, settings and the examples of the engine are left out on purpose: they would crowd out the real story.
- A merge conflict below `.shiori/`: resolve the story first, then run `shiori sync`.
