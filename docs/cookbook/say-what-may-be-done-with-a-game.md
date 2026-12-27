# Say what may be done with a game

Use this before a game is given to others: which license holds for its code, its story, and its pictures, models and sounds.

This is no legal advice. The terms of services change, so read them again before a release.

## Files

| File | What you do there |
|---|---|
| `licenses/*.txt` | Texts for players, in the order of their names. `1-this-game.txt` becomes the chapter "this game" |
| `licenses/where-files-come-from.md` | A table of all files that somebody else or a service made. Only `.txt` is packed, so this stays in the repository |
| `LICENSE` | The license of the code, where hosts of repositories look for it |

You need not write anything about the engine, the rules, the fonts and the libraries. `pnpm player` collects them from what is really packed.

## Steps

1. Ask the authors what they want to allow, for each kind of thing. Everybody who wrote has to agree. A common split:

   | Part | License |
   |---|---|
   | Code | MPL-2.0, as the engine |
   | Story, dialogues, quests | CC BY-SA 4.0, if changed versions shall stay free too |
   | Files under terms of somebody else | what those terms allow, and nothing more |

2. List every model, picture and recording in `where-files-come-from.md`: file, what it is, service and model, day, paid plan or not. If nobody knows where a file comes from, it does not go out.

3. Read the terms of each service for four things: who owns the result, whether it may be passed on, whether it may be passed on alone, and whether others may train AI with it.

4. If a service forbids training, do not put its files under CC, GPL or CC0. Those licenses let everybody use the files for anything, and take no further conditions. Write a notice of its own instead, and say in it that it is not an open source license.

5. Write `1-this-game.txt`: which license holds for what, whom to name, and that AI made some of it, if so. Put the full text of each license beside it, `2-…txt`.

6. Files that may not be offered alone stay out of a public repository. Let git ignore them. The packed game contains them.

## Check

```sh
pnpm play
```

Options, About, "Rules and licenses" begins with your texts. After them come the engine, the rules, and each library with its version.

## Pitfalls

- A repository without a license allows nothing, even if it is public.
- What was once given away under CC or MPL cannot be taken back for those who have it.
- Recordings of real bands need their permission, also in a free game.
- `pnpm player` packs every file in `assets/heroes/files` of the engine. Look into `player/files` before you give the game away.
