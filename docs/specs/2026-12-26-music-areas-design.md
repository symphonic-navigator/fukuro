# Music areas and lists of tracks

Asked for by Chris on 2026-12-26: areas that one can draw, with music of their own and room for a script ("by night another music than by day"), and lists of tracks that play one after the other or shuffled. **(call)** marks what the builder decided.

## What there is

- **Areas** lie in the scene (`music-areas`): rectangles or discs, several per area, on all floors or between two heights. The leader of the party decides, the smallest area counts, and an area is only left three quarters of a square behind its edge, so that nothing flickers. **(call)**
- **Each music is a track, a list, silence, or a script.** Without a word from the area the scene decides. A fight keeps the area where it began. **(call)**
- **Lists** are files of the game, not of a scene, because many places share them. **(call)** The Studio writes them.
- **Lists go on where they were.** Whoever comes back to an area hears the song from where they left it. **(call)**
- **Scripts** are TypeScript in `music/scripts.ts`. They only look and name a music. `by-hour` is always there, so day and night need no code. Their parameters are described as data, so the Studio can ask for them.
- **The time of day** comes from the clock of the rules. `hour` in the scene says when the game begins. The light does not follow it.
- **Recordings lie beside the lists**, and git ignores them in the engine. The old place, `assets/heroes/files/music-*.mp3`, still works.

## Not chosen

- Lists inside the scene: simpler, but the same list would be copied into every scene.
- Areas as painted squares: free shapes, but thousands of entries in one large world.
- Conditions in YAML in place of scripts: they would have to grow with every new idea.

## Not there yet

- Light that follows the time of day.
- Music that changes its layers instead of the track.
