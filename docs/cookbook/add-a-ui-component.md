# Add a part to the interface library

Use this when a screen needs something that `packages/ui` doesn't have yet, and another screen could use it too.

Look first at what is there:

| Part | For |
|---|---|
| `Frame` | Boards and rope around something: `big`, `small`, `plank`, `slot`, `wheel`, `rule` |
| `Plank` | The one thing to press here. With `data-ui-key` it shows its button by itself |
| `Ways` | The answers to a question, each with its button: [ask-the-player-something.md](ask-the-player-something.md) |
| `Row` | A line of a list |
| `Choice` | A row with a value that goes on to the left and to the right |
| `SpokeWheel` | Places in a circle that never change. Give it eight, with `null` for the empty ones: so the picture is drawn. With any other number the picture is cut and put together anew, so that its lines lie between the places |
| `Heading`, `Rule`, `Bar`, `Meter`, `Facts`, `Float`, `Needle` | Titles, lines, amounts, the mark of the quest |
| `Glyph`, `Sign`, `Portrait`, `ItemSlot`, `PartyCard`, `CostMark` | Symbols, faces, things, people, what an action costs |
| `Cap`, `Hints` | A button of whatever the player holds, and the line at the bottom |

## Files

| File | What to do there |
|---|---|
| `packages/ui/src/parts.tsx` | The component. With boards around it: `skin/frame.tsx` |
| `packages/ui/src/style.css` | Its looks. With boards around it: `skin/skin.css` |
| `packages/ui/src/index.ts` | Nothing: everything in these files is exported |

## Steps

1. Write a component that gets everything through its props: words, numbers, a `GlyphName`, a `Face`, functions. It must not know what a spell or a hero is. A complete small one:

   <!-- from: packages/ui/src/parts.tsx -->
   ```tsx
   export const Meter = ({ value, color, label }: { value: number; color?: string; label?: string }) => (
     <span className="ui-meter" role={label ? 'meter' : undefined} aria-label={label} aria-valuenow={label ? Math.round(value * 100) : undefined}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} /></span>
   )
   ```
2. Give it a class that begins with `ui-` and style it in `style.css`. Take colors and letters from the variables at the top of that file, and write every size in units. One unit, `var(--u)`, is 16 pixels on a usual screen, more on a large one, and as much more as the player wants:

   <!-- from: packages/ui/src/style.css -->
   ```css
   .ui-meter { display: block; height: calc(0.25 * var(--u)); border-radius: 2px; background: color-mix(in srgb, var(--ui-ink) 18%, #0009); overflow: hidden; }
   ```
3. Whatever can be pressed is a real `<button>`. The controller then finds it by its place on the screen, without another line. If it can't be used now, set `aria-disabled` and say why in `aria-label` or `title`; don't leave it out.
4. The player can enlarge the whole interface (**Settings, Size**), and there are phones. How much room is left stands on the page, as words in `data-room`, and styles can ask for it:

   | Rule | When |
   |---|---|
   | `[data-room~=snug] .ui-thing` | Party, skills and orders no longer fit beside each other |
   | `[data-room~=narrow] .ui-thing` | Two columns no longer fit |
   | `[data-room~=tight] .ui-thing` | A phone held upright, or very large letters |
   | `[data-room~=low] .ui-thing` | A phone held across: there is no height |
   | `[data-room~=palm] .ui-thing` | The same, and a finger plays: [play-on-a-phone.md](play-on-a-phone.md) |

   Code that needs a size in pixels asks `unitSize()`. Code that measures the window has to convert, with the functions from `@fukuro/ui`:

   | Instead of | Write |
   |---|---|
   | `innerWidth`, `innerHeight` | `uiWidth()`, `uiHeight()` |
   | `event.clientX`, `getBoundingClientRect()`, `stage.toScreen()`, when it becomes a `left` or a `translate` | `toUi(…)` |
   | `matchMedia('(min-width: …)')` | `uiWidth() >= …` and a listener for `resize`. It also comes when the size changes |

   Two rectangles compared with each other need no conversion. A canvas gets its pixels from `getBoundingClientRect()`, not from `clientWidth`, or it is blurred when enlarged.
5. Whatever the light can be on glows by itself, because `Frame` and `Row` know the lamp. Something of your own can ask for `[data-pad-on]` and `:focus-visible`.
6. Fill it with content in `apps/studio/src/gui`, where rules and library meet.

## Check

- `pnpm typecheck` and `pnpm check:imports` pass. The second one fails if the library imports the rules.
- Try it with a controller: walk onto it with the D-pad and press A.
- Set **Settings, Size** to 150 and 200 %. Nothing may leave the window, and what follows the pointer has to stay beside it.

## Pitfalls

- Tailwind classes don't work inside `packages/ui`. Write CSS.
- A button inside a button breaks. Inside a button use `Frame` with `as="span"`.
- No `px` for sizes. A line of one or two pixels is fine, everything else has to grow with the letters.
- `disabled` hides the reason from the mouse. Use `aria-disabled` where the player should learn why.
