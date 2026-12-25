# Files of the heroes

Models (`brana.glb`) and recordings (`brana-strike-1.mp3`) belong here. They are not in the repository.

Everything works without them: the hero gets the figure built by code, and nobody speaks.

## A model

- One skinned mesh that stands on the ground and looks toward +z, with closed fists. About 25,000 triangles and pictures of 1024 pixels are enough.
- Clips as animations in the same file. `../src/figures.ts` says which clip belongs to which pose, when a blow lands, which bones are hips, hands and feet, and where a grip lies in the fists.
- Weapons are not part of the model. They come from the equipment and are put into the fists.

`/gallery.html?gl&poses=figure.brana&weapon=greatsword` shows a figure in all its poses.

## Recordings

`<voice>-<moment>-<take>.mp3`, takes from 1 to 4. Moments are `start`, `move`, `strike`, `hurt`, `won` and `down`.
