# From place to place

*2026-12-27. The first stage of one large connected world. What Chris decided is marked **[Chris]**. Marked **(call)**: a decision made while building; change it if you disagree.*

## What it is for

A game has one large world and rather few scenes. **[Chris]** Caves, deep cellars and other worlds stay scenes of their own, and one gets there with a fade. Houses are walked into without one. **[Chris]** Later stages join neighbouring scenes without a seam; a region that sleeps is stored as a scene is that was left. So saves change once.

## The format

- A scene has `passages`: `key`, `name`, `at`, `height`, `to`, `arrive`, `through`, `secret`.
- The file name of a scene is its name for the rest of the game: in `to`, in saves, and in `scene/key` for objects.
- One arrives at the way back, unless `arrive` says otherwise.

## Leaving and arriving

- `depart` packs what stays: creatures, their gear, conditions, containers and loot, minds and rounds, as `LeftPlace { since, run, packed }` in `left[scene]`.
- `arriveAt` sets up the new scene without its own heroes, or unpacks it. Names of creatures are unique through the whole game.
- Party, reserve, companions, pets, bag, money, story and clock are not touched.
- A member who was told to wait stays there, and belongs to the party still. **(call)**
- `travel` does both. It is pure: state in, state out.

## Places sleep

What passes while nobody looks is made up on return: spells run out, merchants restock, guards stand where their round takes them, the wounded are well after 8 hours, the dead stay dead, nobody respawns. The story can change a place that sleeps. **[Chris]**

## Saves

- Version 2 of the envelope: `place` is the file name of the scene. The scene itself is in the save only if it differs from its file.
- So a scene that was mended in a new version is the mended one in old games. People, objects and secrets that are new appear; whoever is gone from the file but alive in the save stays. **(call)**
- Older saves carry their scene and load as before.

## In the Studio and the player

- A golden sign on the ground, 0.45 seconds to dark, the name of the place, and light again. Time stands still meanwhile.
- The other scene is the one in the editor if it is open there with changes.
- Checks: a way leads to a scene that exists, one that leads back or an end to arrive at, the same story, a place to stand.

## Not now

Travel by map to places already found. Scenes that lie side by side without a seam. Doing things in two scenes at the same time.
