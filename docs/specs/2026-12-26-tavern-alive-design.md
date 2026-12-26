# The tavern comes alive

Asked for by Chris on 2026-12-26: "The Dry Cellar" shall look like a designed place, as the cave does, with music, a model for the innkeeper and the rats, and every line spoken. Music gets quieter while people talk, and a fight has its own. **(call)** marks what the builder decided.

## What there is

- **A room as a landscape** (`land.tavern`). Same size and the same places as before, so the story did not change. Bar with shelves, open hearth, straw heap, tables, stairs, windows, two doors. Everything is made by code.
- **Light is worked out once** and kept on the corners of the geometry and in a map of the floor, in four kinds: fire, candles, moon, open sky. A picture only adds them up. That is why a weak graphics chip gets soft shadows as well. **(call)**
- **People throw long shadows away from the fire.** They are worked out in the material of the floor, without a shadow map, at every level of quality. **(call)**
- **Parts of a landscape follow the story.** The cellar door is closed, open or kicked in, by the states of the story. This is a general field of scenes, `parts`. **(call)**
- **Walls that the camera looks over go down.** The camera begins in the south-west, so that bar, hearth and cellar door are in view. **(call)**
- **Voices:** one recording per line, named by the permanent ID of the text. The answers of the player are not spoken, because each hero would need a voice of their own. **(call)** The next choice cuts off the line before.
- **Whoever speaks moves**, with the pose `talk`.
- **Music:** `calm`, `fight` and `around` per scene. While people talk, music falls to about a third; the fire hardly gets quieter. Tracks fade into each other. Settings has a slider of its own. No music in the editor. **(call)**
- **Beasts fall on their side.**

## What stays out of the repository

Models and recordings come from services whose terms may clash with an open license. They lie in `assets/heroes/files`, which git ignores. Without them the scene has the figures built by code and is silent.

## Not there yet

- Voices for the heroes' own answers.
- A model for Odo and for the dog Crumb.
- Doors that open while one watches: the door changes at once.
