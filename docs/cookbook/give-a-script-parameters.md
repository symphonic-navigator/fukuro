# Give a script parameters

Use this when somebody should be able to set how a script behaves without opening its code: how strong, how often, which color, which sound. A script says what there is to set, as much or as little as it likes. The Studio makes a control of each, and the check knows what may be given.

It is the same for every kind: rules, fights, dialogues, shops, music, lines on a page, words around a fight, and shows.

## Files

| File | What you do there |
|---|---|
| The script itself, in `scripts`, `code` or `music` of the game | `params` |
| The YAML file that names the script | What is given, if it is not the default |

## Steps

1. Declare them in `params`, by the name they have in YAML:

   <!-- from: apps/studio/test/other-game/scripts/pressure.ts -->
   ```ts
     params: {
       below: { kind: 'share', doc: 'Hurt badly means that less life than this is left', default: 0.5 },
       glow: { kind: 'color', doc: 'The color of hot iron', default: '#ff7a1a' },
     },
   ```

   | `kind` | In YAML | In the Studio |
   |---|---|---|
   | `number` | `12` | A slider if it has `from` and `to`, otherwise a field |
   | `share` | `0.35` | A slider from 0 to 100 % |
   | `span` | `[2, 4.5]`, the smaller one first | Two sliders, at least and at most |
   | `yes-no` | `true` | A box to tick |
   | `choice` | One of `options` | A list |
   | `color` | `"#ff7a1a"` | The colors of the system |
   | `text` | `1d6` | A field |
   | `music`, `sound` | The name of a track, a list or a recording | A list, `sound` with a button to listen |
   | `who` | The key of somebody in the scene | A list of them |

   | Also | What for |
   |---|---|
   | `doc` | One sentence for whoever sets it. It stands below the control |
   | `name` | What stands beside it. Without it: the key, in words |
   | `default` | Without it the parameter has to be given |
   | `from`, `to` | The least and the most. The check refuses anything beyond |
   | `step`, `unit` | How far one step of the slider goes; `s`, `ft` or whatever stands behind the number |

2. Read them. Whatever is not given has its default already.

   | Kind of script | Where they are |
   |---|---|
   | All of `defineScript` | `ctx.params`, with their types: `span` is two numbers, `choice` one of its words |
   | Shows | `stage.with` |
   | `defineFightScript` | `with` |
   | `defineMusicScript`, `defineLine` | `params` |

3. Give them in YAML, or with the controls:

   | Where in the Studio | What can be set there |
   |---|---|
   | The panel of a scene: shows, music, areas with music, plan of a fight | The scripts of that scene |
   | **Files**, any file, **Scripts** beside **Text** | Every script the file names: features, actions, dialogues, shops, lines, `combat` in `game.yaml` |
   | While you play, **Scripts** above | Shows and music of the scene, heard and seen at once |

   Only what differs from the default is written. **as usual** takes it out again. Remarks in the file stay.

## Check

```sh
pnpm check       # in a game: unknown names, values that are too large, wrong declarations
npx vitest run packages/crpg/test/params.test.ts packages/game/test/scripts.test.ts apps/studio/test/controls.test.ts    # in the engine
```

## Pitfalls

- Give a number `from` and `to` if there is any sense in it. Without both there is no slider.
- `from` and `to` are for the check, too. Making them narrower later can break scenes that are there already.
- A show that gets a new value while it runs begins anew, unless it says `live: true` and reads `stage.with` each time: [write-an-ambient-script.md](write-an-ambient-script.md).
- Plans of fights count from the next Play. Content and stories count as soon as they are saved and loaded again.
- If another scene than the one in the editor is played, what you set there is gone when you stop. The window says so.
- A formula or a list in the place of a value has no control. It is shown, and changed in the text.
- Scripts with a schema of zod in `params` have controls as well, as far as the schema says numbers, words, choices or yes and no. The text below comes from `.describe()`.
