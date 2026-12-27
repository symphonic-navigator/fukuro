# Add a part to the interface library

Use this when a screen needs something that `packages/ui` doesn't have yet, and another screen could use it too.

## Files

| File | What to do there |
|---|---|
| `packages/ui/src/parts.tsx` | The component |
| `packages/ui/src/style.css` | Its looks |
| `packages/ui/src/index.ts` | Nothing: everything in `parts.tsx` is exported |

## Steps

1. Write a component that gets everything through its props: words, numbers, a `GlyphName`, a `Face`, functions. It must not know what a spell or a hero is. A complete small one:

   <!-- from: packages/ui/src/parts.tsx -->
   ```tsx
   export const Meter = ({ value, color, label }: { value: number; color?: string; label?: string }) => (
     <span className="ui-meter" role={label ? 'meter' : undefined} aria-label={label} aria-valuenow={label ? Math.round(value * 100) : undefined}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} /></span>
   )
   ```
2. Give it a class that begins with `ui-` and style it in `style.css`. Take colors, letters and sizes from the variables at the top of that file:

   <!-- from: packages/ui/src/style.css -->
   ```css
   .ui-meter { display: block; height: 4px; border-radius: 2px; background: color-mix(in srgb, var(--ui-ink) 18%, #0009); overflow: hidden; }
   ```
3. Whatever can be pressed is a real `<button>`. The controller then finds it by its place on the screen, without another line. If it can't be used now, set `aria-disabled` and say why in `aria-label` or `title`; don't leave it out.
4. The player can enlarge the whole interface (**Settings, Size**). Styles need nothing for it: write `px`, `vw`, `vh` and `@media` as always, they count in the room that is left. Only code that measures the window has to convert, with the functions from `@fukuro/ui`:

   | Instead of | Write |
   |---|---|
   | `innerWidth`, `innerHeight` | `uiWidth()`, `uiHeight()` |
   | `event.clientX`, `getBoundingClientRect()`, `stage.toScreen()`, when it becomes a `left` or a `translate` | `toUi(…)` |
   | `matchMedia('(min-width: …)')` | `uiWidth() >= …` and a listener for `resize`. It also comes when the size changes |

   Two rectangles compared with each other need no conversion. A canvas gets its pixels from `getBoundingClientRect()`, not from `clientWidth`, or it is blurred when enlarged.
5. Fill it with content in `apps/studio/src/ui`, where rules and library meet.

## Check

- `pnpm typecheck` and `pnpm check:imports` pass. The second one fails if the library imports the rules.
- Try it with a controller: walk onto it with the D-pad and press A.
- Set **Settings, Size** to 150 and 200 %. Nothing may leave the window, and what follows the pointer has to stay beside it.

## Pitfalls

- Tailwind classes don't work inside `packages/ui`. Write CSS.
- A button inside a button breaks. `Slot` turns into a plain picture if you give it no `index` and no `onPress`.
- `disabled` hides the reason from the mouse. Use `aria-disabled` where the player should learn why.
