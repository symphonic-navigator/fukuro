# Manage game projects in the Studio

Use this when somebody wants to fetch a game, change over to another one, get its newest version or send changes, without a terminal. And when you add another action to that window.

**What people can do there:** the button **Projects** at the top, with `pnpm dev` or `pnpm studio`. In a narrow window it hides; Ctrl + K finds it. A Studio that was put online does not have it, because no program is behind the page.

- **Connect another one** takes the address of a repository, or just `somebody/a-game`. It is cloned into `games/` in the engine, which Git ignores, and its packages are installed.
- Games in `games/` and games in folders beside the engine are in the list. **Open this game** changes over. The next `pnpm dev` or `pnpm studio` in the engine opens the same one; started in the folder of a game, they open that game.
- The button with the name of the scene shows **all scenes as a tree**: every game is a branch, and its scenes hang on it by the story they tell. Those without a story hang under fights or places, as their `begins:` says. Nothing has to be kept for that. A scene of another game opens that game along with it. Changes that are not saved wait in the game that was left. A Studio that was put online has only its own game there.
- **Get the newest version** fetches and joins. The engine is in the list too, and gets its new packages along with it.
- **Send my changes** shows the files, gives new texts their permanent IDs, brings the vectors of [Shiori](search-the-story.md) up to date, makes a commit, joins what is new, and pushes to the branch of the same name. The engine only sends to a branch of its own.
- If the IDs or the search cannot be done, for example because Shiori or its key is missing, the changes are sent all the same, and the window says what was skipped.
- If two have changed the same place, no file is touched. One chooses for each file, and the own version stays in a branch `before-joining/…`. Or **Send as a branch of its own**, for an agent to join.

## Files

| File | What you do there |
|---|---|
| `apps/studio/src/projects.ts` | `Wish`: everything the page may ask for. `standing`: how things stand, in words |
| `apps/studio/projects-folder.ts` | `readWish` checks a request, `#do` carries it out, `BUSY` says what is going on |
| `apps/studio/projects-git.ts` | `Repository`: the calls of Git. `explained`: what Git says, as a sentence |
| `apps/studio/projects-tidy.ts` | `tidy`: what is done to a game before it is sent. Add another such step here, and let it fail with a sentence, not with an error |
| `apps/studio/src/ui/Projects.tsx` | The window |
| `apps/studio/src/scene-tree.ts`, `apps/studio/src/ui/SceneTree.tsx` | The tree of scenes: `leavesOf` says what a scene shows in it, `twigsOf` what hangs together inside a game, `searchTree` what a search looks at. `scenes()` in `projects-folder.ts` reads the games for it |
| `apps/studio/test/projects.test.ts` | Real repositories in a temporary folder |

## Steps

1. Write the test first. `house()` in the test file makes an engine, a server, somebody else, and the game in `games/`.
2. Add the wish to `Wish`, and to `readWish`. Take over only the fields it needs, as short text. A project is always named by its ID, never by a path.

   <!-- from: apps/studio/projects-folder.ts -->
   ```ts
    case 'open': case 'get': return { do: it['do'], id: text(it['id'], 200) }
   ```

3. Add a method to `Repository`. Begin with `#ready()`, and call Git with a fixed list of arguments. Text from a person stands behind `=` or behind `--`, so that it is never an option.
4. Carry it out in `#do`, and give it words in `BUSY`. Throw `Plain` with a sentence for the person. If files may have changed, end with `#renewed`.
5. Add the button. Ask with `ask({ do: … })`; the window follows by itself, also when the page loads anew.

## Check

```sh
npx vitest run apps/studio/test/projects.test.ts
```

Then `pnpm dev`, press **Projects**, and try it with a repository that may break.

## Pitfalls

- Never add a wish that takes a command, an option or a path. Whoever can send it could run anything on that computer.
- Requests go through `serveLocally`. It refuses other computers and other pages, those on other ports of this computer too. Keep it that way.
- Uncommitted work has to be in a commit before anything is joined. Look for conflicts with `merge-tree`, which touches no file. It needs Git 2.38.
- A game says `../fukuro` for the engine. In `games/` a link of that name leads back to the engine, so one and the same game works there and beside the engine. Do not write other paths into games.
- `games/` lies inside the pnpm workspace of the engine. A game needs a `pnpm-workspace.yaml` of its own with `packages: []`; without it use `pnpm install --ignore-workspace` there. The Studio does so by itself.
- Never delete `games/` while cleaning up. There may be work in it that was not sent.
- The Studio never signs in. It uses what Git has on the computer: a credential helper, `gh auth login`, or an SSH key.
