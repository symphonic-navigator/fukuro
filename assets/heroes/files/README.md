# Models, voices and music

Models (`brana.glb`), voices (`brana-strike-1.mp3`, `line-<ID>.mp3`, `line-<ID>.hero-woman.mp3`) people whom sliders can shape (`person.body`, `person-<clothes or hair>.body`) and music (`music-tavern.mp3`) belong here. They are not in the repository.

Everything works without them: a figure built by code stands in, and nothing sounds. Recipes: [people from one body](../../../docs/cookbook/shape-people-from-one-body.md), [models](../../../docs/cookbook/add-a-creature-model.md), [voices](../../../docs/cookbook/give-a-story-voices.md), [music](../../../docs/cookbook/add-music-to-a-scene.md).

## A model

- One skinned mesh that stands on the ground and looks toward +z, with closed fists. About 25,000 triangles and pictures of 1024 pixels are enough.
- Clips as animations in the same file. `../src/figures.ts` says which clip belongs to which pose, when a blow lands, which bones are hips, hands and feet, and where a grip lies in the fists.
- Weapons are not part of the model. They come from the equipment and are put into the fists.

`/gallery.html?gl&poses=figure.brana&weapon=greatsword` shows a figure in all its poses.

## Recordings

- `<voice>-<moment>-<take>.mp3`, takes from 1 to 4: calls in a fight. Moments are `start`, `move`, `strike`, `hurt`, `won` and `down`.
- `line-<ID>.mp3`: a line of a dialogue, by the permanent ID of its text. `pnpm story lines` lists them.
- `music-<name>.mp3`: music and sounds of a place, named in the field `music` of a scene.
