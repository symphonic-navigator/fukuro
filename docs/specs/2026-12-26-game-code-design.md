# Code of a game: shaders, shows, panels, looks, screens

Asked for by Chris on 2026-12-26: own code (shaders, interface, shows) in the editor, as an interface, portable, so that the same code goes on working in the finished game. Later that evening: enough hook points, also for a title screen that moves and for credits. The measure: a fire show to music in a boss fight, without touching the engine.

Everything marked *(call)* was decided by Claude and is easy to change.

## The idea

Every game starts from the same program. What is special about it lies in its folder: scenes, stories, content, music, and now `code/`. The Studio opens that folder today, the runtime of finished games will open it tomorrow. Neither is named in the code of a game.

`packages/game` (`@fukuro/game`) holds both halves:

- the contract: what `code/index.ts` may contain, and what it gets to work with,
- everything that runs it: `Shows`, `GamePanels`, `ScreenView`. A host only says what it sees and hears, through `ShowHost`. The Studio is the first host.

## What a game can bring

| Part | What it is | Where it applies |
|---|---|---|
| `assets` | Things to put down, with their own shaders. The same `Asset` the engine uses | In the palette and in every scene |
| `shows` | Something for the eyes and ears that runs beside the game: light, fire, sound, camera | Where a scene or a screen names it |
| `panels` | React components over the picture | In every scene, as long as they show something |
| `looks` | A shader for the finished picture | Settings, a scene, a show, a screen |
| `screens` | Title, intro, loading, pause, game over, credits, and any others | Where the host goes, or where a screen leads |
| `tempos` | Beats per minute of tracks | `beat` in shows |
| `css` | Styles for panels and screens | Always |

`code/files` holds pictures, sounds and whatever else the code reads.

## Decisions

1. **Shows and the state are separate.** A show cannot change the game. Which shows run follows from the state (`during`, `when`), so saving, loading and skipping need nothing special. Panels change the game only with effects of the story.
2. **Everything a show does is undone when it ends**, however it ends: lights, sounds, camera, music, look. The author cleans nothing up.
3. **A mistake ends that show, panel or look, not the game**, and is reported.
4. **Events are found by comparing what the host sees**, so every host has the same ones: fight, peace, round, turn, health, down, beat, and each cue.
5. **Beats come from the clock of the sound.** Without a recording, or without sound, a silent clock keeps the same time. There is no guessing of beats from the recording *(call)*.
6. **A screen is not a special case.** It is a scene as background with shows, look and music, and a component on top. So a moving title and rolling credits need no system of their own *(call)*.
7. **Hook points can be added.** Names that the host does not know are kept, not refused; `can` says what a host is able to do. A new hook point never breaks old code.
8. **One picture, one pass.** Looks work inside the last step that is drawn anyway. The hand-drawn look adds no pass, and with `plain` it even saves those for soft corners and glow.
9. **The number of lights is fixed when a show begins** and depends on the quality. New lights later would make the graphics chip build every material anew.
10. **Trust.** The Studio runs the code of a game with all rights of its page; open only games you trust. The runtime may run it in a box without network and storage, so code of a game must not use `fetch`, `localStorage` or workers. Files come by name through `engine.file` *(call)*.
11. **One flash, never a strobe.** At most one flash in half a second, and hardly any flash or shake for those who ask their system for less motion.

## Left out for now

The runtime itself. Replacing windows of the engine, such as the dock. Phases of a boss as events; until the enemy AI knows them, shows go by health.
