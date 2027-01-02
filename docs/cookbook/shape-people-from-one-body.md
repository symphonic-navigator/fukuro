# Shape people from one body: sliders, clothes, hair

Use this when you want a new slider, new clothes, a new hairstyle or new colors for people whom sliders can shape, or when such a person looks wrong.

How it works:

- There is **one body**. Its points lie twice in the file: where they are on a woman, and where on a man. A person is a mix of both, for body and face apart.
- A **slider** pushes some points a little further. The file says for each slider which points, and how far at 1.
- **Clothes and hair have no sizes.** Each of their points knows four points of the skin below it and goes where they go. So one piece fits every body.
- **Bones** go along with the skin around them. A clip is only turns of bones, so the same walk fits short legs and long ones. The height of the hips is counted in leg lengths.
- What lies below clothes is **not drawn**, so it cannot come through.
- **Colors** are masks: red is the first color, green the second. The light and dark of the picture stay.
- **Age** is one number in years. Nobody has a shape "old" alone: from 28 on it pushes sliders that are there (cheeks thinner, nose and ears longer), adds a shape of its own (lids, bags, jowls), bends the back, and lets wrinkles, spots and paler skin come through. Shape and surface have to go together. Wrinkles alone look like make-up.
- **Wrinkles** are a normal map: no triangles, only a picture that says which way the light falls on each spot. It lies around the head like a label around a jar, so no seam of the skin's own picture runs through it. `face-marks.ts` draws it, the freckles, the spots and the shadow of shaved hair, with numbers only.
- **Eyes** are drawn in the shader, not painted: iris and pupil stay sharp from any distance, and each eye can have its own color.
- **Animal ears** are made by code and stand on top of the head. Whoever has them has no human ones: `humanEars 0` pulls the skin flat where those are. **Ears > Size** makes the animal ears larger, too.
- **Scales** are drawn in the shader too. Each is whole or not there at all, so a patch ends scale by scale and not at a line. They lie in the measures of the woman in the file, so every slider, every age and every face takes them along. From afar only their color is left.
- **Cracks** are drawn in the shader as well, in the same measures: clods of dry skin with a net of gaps between them. In some places something glows in the gaps. Each has a color, so `none` is a word of its own: nothing glows.
- **Claws** are made by code at the tips of the fingers, and the backs of the hands get scales with them.
- **Peoples** are no bodies of their own. A dwarf is a broad person of 130 cm with short legs, a halfling a slight one of 108 cm. The height counts from the ground to the top of the head, so shorter legs make all the rest bigger. That is why a dwarf looks sturdy and not like a small human.
- A **look** is one line of plain text for the shape, `height 172, weight 0.35`, and a few words for the rest. It lies in the save. Whatever a reader does not know, it leaves out.

## Files

| File | What you do there |
|---|---|
| `packages/body/src/features.ts` | `FEATURES`: features of a face that no file has, one line each: brow bone, crooked nose, double chin |
| `packages/body/src/form.ts` | `BODY`, `FACE`: the sliders. `QUIET`: what only data says, such as `legs`. `FACES`: kinds of faces to begin with |
| `assets/heroes/src/person.ts` | `CLOTHES`, `PERSON_HAIR`, `EYES`, `IRIS_KINDS`, `PUPIL_KINDS`, `GLOW_KINDS`, `SCALE_KINDS`, `CRACK_KINDS`: what there is, and the usual colors. `PEOPLE`: figures to begin with |
| `apps/studio/src/game/anybody.ts` | Colors in the editor: `SKINS`, `HAIRS`, `CLOTHS`, `TRIMS`. Also people by chance |
| `content/heroes`, `content/ancestries` | `looks`: how ready-made people look. `look`: what makes a dwarf, a halfling, an elf |
| `packages/body/src/shape.ts` | `AGED`: which sliders the years push, and how far |
| `content/classes`, `content/hero-kinds` | `outfit` and `cloth`: what a class wears, and what one begins with |
| `assets/heroes/files/person.body`, `person-<name>.body` | The body, and one file for each piece. Not in the repository |
| `assets/heroes/tools/pack-body.ts` | Makes these files from a study |
| `assets/heroes/tools/fit-clothes.py` | Fits clothes from a model file to the body and puts them into the study |
| `assets/heroes/tools/face-marks.ts` | Draws wrinkles, freckles, spots, shaved hair |
| `assets/heroes/tools/shave-side.ts` | Makes the sidecut out of the long hair |
| `assets/heroes/tools/tuck-in.ts` | Moves a lower layer of cloth deeper, so that it stays below the upper one |
| `assets/heroes/tools/check-clothes.ts` | Looks at clothes on eleven bodies and counts what is wrong |
| `packages/render/src/person.ts` | Skin, eyes, cloth, eyelids, fewer triangles from afar |

## Steps

**A new color.**

Add it to the list in `anybody.ts`, or to `EYES`. Players can pick any other color too.

**A new slider.**

1. The body file needs a shape with its name: points, and how far each goes at 1, on the woman and on the man. It comes from `shapes` in the study. Without it the slider moves and nothing happens.
2. Add a line to `BODY` or `FACE`: key, name, least, most, usual, step. The editor shows it, saves keep it, **Surprise me** uses it if it is one of the face.

   <!-- from: packages/body/src/form.ts -->
   ```ts
     { name: 'Mouth', sliders: [slider('mouthWidth', 'Width', -1, 1.3), slider('mouthHeight', 'Height'), slider('mouthForward', 'Forward'), slider('lips', 'Lips', -1, 1.3), slider('lowerLip', 'Lower lip'), slider('smile', 'Corners')] },
   ```

3. A key never changes its name: saves know it.
4. A shape can also be counted from the points of the woman when the file is opened, so that no file has to change: `seat` and the rounder `bust` in `packages/body/src/curves.ts`. Keep it flat in the middle. A push that comes to a point looks like a cone.
   **For a face this is the usual way.** Add a line to `FEATURES` in `features.ts` with the key of the slider. It gets a point of the plain woman and says how far that goes; the comment there says how high chin, mouth, nose and eyes are. Her points are those of the man, too, so one line is enough for both. Hair, beards and expressions follow by themselves.

   <!-- from: packages/body/src/features.ts -->
   ```ts
     /** The bone above the eyes. */
     browRidge: (x, y, z) => by(near(x, y, 0.024, 1.606, 0.026, 0.0095) * front(z), 0, -1.5, 6),
   ```

   To make something narrower, pull each point by a share of its own distance (`chinWidth`), not all by the same millimeters. Otherwise they pile up in a ridge.
5. Give it a body in `BODIES` of `assets/heroes/tools/check-clothes.ts`, look at the result from the side, and check the clothes.

**A new shape of the eyes.** Add a name and its sliders to `EYE_SHAPES` in `form.ts`. All of them set the same sliders.

**A new people.** This is how it looks. What it can do: [add-a-people.md](add-a-people.md).

1. Give the ancestry a `look`. `body` turns an ordinary person into one of this people. Push what is there with `times` and `plus` and do not set it anew, or all of them look alike. `beards` is the share of the men who have one.

   ```yaml
   look: { beards: 0, body: { height: { times: 1.02 }, elfEars: 1.1, weight: { plus: -0.3 } } }
   ```

2. Data may go down to 95 cm, further than the slider in the editor. `legs` is how long the legs are for this body: 1 as usual, 0.64 on a dwarf.
3. Is it further from a human than a dwarf is? Then add it to `BODIES` in `check-clothes.ts`, and look at the numbers of all clothes.
4. A people without `look` looks human. In a scene, `shape: 'height 130, legs 0.64, weight 1'` says the same for one person.

**Another place for scales.**

1. Add its name to `SCALES` in `packages/render/src/person.ts` and to `SCALE_KINDS` in `assets/heroes/src/person.ts`, in the same order, and draw it in `scaledAt`, from 0 to 1. `turn` is how far a place is from the middle of the face around the head, in radians: an eye is at 0.44, a temple at 1.1, an ear begins at 1.4. `y` is the height on the woman in the file: an eye is at 1.579, the lips are at 1.51, the chin is at 1.465.
2. Offer it: `choices: { scales: [...] }` of a people or a feature, see [say-what-things-look-like.md](say-what-things-look-like.md).
3. Look at it on a woman and on a man, from the front and from the side:

   ```text
   /sheet.html?gl&size=520&wide=0.9#[[{"face":true,"high":0.24,"turn":-20,"look":{"asset":"figure.person-man","scales":"throat","scaleColor":"#9c2018"}}]]
   ```

**Something rare on the skin.** What only some people have must not be in the material of everybody: a phone has to prepare all of it before it can draw the first face. Cracks and scales each have a switch in `Rare`, and `rareOf` says who needs which. `Wardrobe.skin` makes one material for each mix that somebody has. Something new of this kind gets a switch there as well, and all that belongs to it stands behind that switch in `skinOf`.

**Another kind of cracks.** Add its name to `CRACKS` in `packages/render/src/person.ts` and to `CRACK_KINDS` in `assets/heroes/src/person.ts`, in the same order. `cracksOf` says how big the clods are and how wide the gaps. Look at it with `"cracks":"deep","crackColor":"#ff6a1e"` in the address above, also from afar: there the net must melt into the color of the skin and not flicker.

**A new iris or pupil.**

1. Add its name to `IRISES` or `PUPILS` in `packages/render/src/person.ts`, at the end, and draw it in `gazeOf`: the place on the eye comes as `at`, 1 is the edge of the iris.
2. Add id and name to `IRIS_KINDS` or `PUPIL_KINDS` in `assets/heroes/src/person.ts`. The editor shows it. `foreign: true`: every player can choose it, but chance never does, such as the pupils of a cat. `theirs: true`: only peoples that name it in `choices` or `looks` have it, such as the pupils of a goat.
3. Whether eyes glow is a choice of its own, `eyeGlow`, and works with every iris and pupil. Do not make an iris only for that. An iris that glows as long as nobody says otherwise stands in `glowsItself` in `packages/render/src/person.ts`.

**Other wrinkles or freckles.**

Lines and spots stand in `face-marks.ts`, in meters on the head of the plain woman, and `Landmarks` says where her features are. Then pack `body` again. The shader reads both pictures only if the file has them.

**A new kind of face.**

Add a name and some sliders to `FACES`, for women, men or both. All that is not in it stands in the middle. The editor offers it, and strangers can have it.

1. Say what is special about it with four to six sliders near their ends, and with a few more in between. A face with everything at 0.3 looks like all the others.
2. Take another nose, another jaw and other eyes than the faces that are there. A test counts how far any two are apart.
3. The plain face smiles a little. `smile -0.6` makes the mouth straight.
4. Look at it bald, from the front and the side, next to the others. The address is long, so let a script write it:

   ```
   /sheet.html?size=360&wide=0.8&gl#[[{"look":{"asset":"figure.person-man","style":"shaved","calm":true,"shape":"noseCrooked 1, jawWidth 1.2"},"face":true,"high":0.17,"turn":55}]]
   ```

**People who shall not look alike.**

From afar one sees the outline first: hair, beard, height, girth. Then colors, and only then the face. Two old men with the same hairstyle and the same beard are twins, whatever their noses are like. So for everybody with a name: no hairstyle together with a beard twice, and a kind of face of their own.

**A new beard, or hair that code grows.**

An entry in `BEARDS` or `HAIR` of `assets/heroes/src/hair.ts`. No file is needed. `patches` says where a beard grows, one function for each patch: `lip` and `jaw` are there. `bald` keeps the top of the head free. For hair, add the id to `PERSON_HAIR` as well.

**New clothes or a new hairstyle.**

1. For clothes, get a model of **the same woman wearing them**: draw a picture first, with a picture of the plain woman as reference, then let a model be made of it. Ask for the same bald woman in the same pose with arms held away, from the front, on plain gray, hands and face bare. Cloth in two clear colors, one for each dye. No bag, weapon or cape that touches the arms. The nearer she is to the plain woman, the better the fit.
2. Bring them into the study. The tool finds the bare skin, lays it on the skin of the body, takes the cloth along, cuts face and hands away and ties the rest to skin and bones:

   ```sh
   uv run tools/fit-clothes.py <study> <the plain woman.glb> cloak.glb O7 cloak.json
   ```

   `cloak.json` says what no tool can guess; the head of the script explains every word:

   ```json
   { "main": [[255, 325, 0.25, 1, 0.16, 1]], "second": [[28, 58, 0.3, 1, 0.25, 1]], "loose": 0.2, "cuff": 0, "collar": 1.40, "neck": 1.36 }
   ```

   Read what it prints. "Bare skin off" has to end below 1 mm. If not, the tool took cloth for skin: make `main` and `second` wider, or raise `neck`. Up to 3 mm is fine if `check-clothes` has nothing to say: some models have a second skin below the first, which counts too. Arms and legs in a slightly different pose are bent to those of the body by the tool. The hairstyles were not made with it: the format is `StudyWorn` in `pack-body.ts`.
3. Give it a name in `NAMES` of `pack-body.ts`, and pack only this one. It takes about 20 seconds:

   ```sh
   cd assets/heroes
   node tools/pack-body.ts <study> files/woman.glb files/man.glb files cloak
   node tools/pack-body.ts <study> files/woman.glb files/man.glb files body   # the body has to know the pair
   ```

4. Add a line to `CLOTHES` or `PERSON_HAIR`. The id is the name in the file name.

   <!-- from: assets/heroes/src/person.ts -->
   ```ts
   export const PERSON_HAIR = [{ id: 'tousled', name: 'Tousled crop' }, { id: 'wavy', name: 'Wavy bob' }, { id: 'half-up', name: 'Long, half up' }, { id: 'topknot', name: 'Topknot' }, { id: 'sidecut', name: 'Sidecut' }, { id: 'curls', name: 'Curls' }, { id: 'crown', name: 'Bald on top' }] as const
   ```

5. Check clothes, first by numbers and then by eye:

   ```sh
   node tools/check-clothes.ts cloak
   pnpm dev      # open /sheet.html?clothes=cloak
   ```

   | Number | What it means | Usual |
   |---|---|---|
   | skin | Skin in front of cloth | below 1‰ |
   | layers | A lower layer comes through an upper one | below 5‰ |
   | stretched | Triangles more than twice as long as on the plain woman | up to 100‰ on the heaviest man |
   | holes | One sees through where a body should be | below 6‰ |

   If it is good: `node tools/check-clothes.ts cloak --write`. From then on, worse numbers make the check fail.

**A look in a scene.**

```yaml
looks: { figure: figure.person-man, shape: 'height 176, weight 0.4, jawWidth 0.5, age 52, freckles 0.4', style: topknot, beard: full, hair: '#a5522a', skin: '#c98f66', eyes: '#3f73a6', otherEye: '#c98a1e', iris: rays, pupil: cat, eyeGlow: glowing, outfit: leather, cloth: '#3a2a22', trim: '#a9adb3' }
```

`wings` (`feather`, `bat`, `gossamer`), `tail` (`cat-sleek`, `cat`, `cat-bushy`, `fox`, `imp`), `ears` (`cat`, `cat-tufted`, `cat-folded`), `wingColor`, `tailColor` and `moves` can stand there too: [make-a-movement.md](make-a-movement.md).

People without `looks` are somebody all the same: their name decides, always in the same way, and their class says what they wear. What the scene says goes before that, one word or all of it. Without `figure`, the `pronoun` decides whether it is a woman or a man.

## Check

```sh
npx vitest run packages/body assets/heroes apps/studio/test/making.test.ts
pnpm dev       # open "The festival green", press "Make the hero"
```

What it costs, counted with `pnpm measure` at High, 1280 × 720, on a plain floor. Pictures per second have to come from a real graphics chip.

| Scene | Draws | Triangles | Textures, about |
|---|---|---|---|
| Nobody but a simple figure | 22 | 3,000 | 53 MB |
| One person from the body | 24 | 15,000 | 166 MB |
| Ten different ones | 79 | 134,000 | 280 MB |
| Ten of the older models `figure.woman` and `figure.man` | 65 | 526,000 | 323 MB |

Wrinkles and freckles came later: two more pictures, about 22 MB, once for all people together.

A person has three sets of triangles. Close up it is all that can be seen (70,000 to 100,000), while playing about 25,000, and below 190 pixels about 9,000. Who draws figures calls `Figure.seen(pixels)`. A new shape takes 30 to 50 ms in the editor.

## Pitfalls

- Without the files a simple figure stands there, and the editor still works.
- `packages/body` knows neither three.js nor the rules. Keep it so: tools and tests use it without a window.
- Never make a material for one person. Colors come from `userData.paint`, so ten people share one shader.
- Long hair and a high collar or a hood go through each other. Look at `half-up` and `sidecut` from behind.
- A hem that jumps out while walking hangs on a shin: `loose` ends too high.
- Simplifying layers that nearly touch lets the lower one through. The pack tool leaves out what one hardly sees; look at the sheet with `&size=190` and `&size=400`.
- A number in `BODIES` of `check-clothes.ts` is as far as a slider goes. Give a slider more room, and change it there too.
- The youngest are 20. A child is a small, slim body with a round face, and `bare 1` takes the make-up away.
- The model files come from a service that forbids training with them. They never go into this repository.
