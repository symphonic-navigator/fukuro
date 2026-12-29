# Let people mind what is done

Use this when several people should like or dislike the same kind of deed: the thief grins, the priest does not. You say once what kind of deed it is. Everybody who is there and minds it takes it their own way, also people who are written a year later.

For one person and one moment, an effect `change` on the option is enough: [keep-a-value-between-two.md](keep-a-value-between-two.md). Read that first, it makes the number that is moved here.

## Files

| File | What you do there |
|---|---|
| `settings` in `game.yaml`, or `settings.yaml` of the story | `deeds:`, the words of your game |
| the `.yaml` of a character | `minds:`, what moves them and how much |
| the `.yaml` of a dialogue | `deeds:` on options |

## Steps

1. Name the deeds of your game. Six to ten are plenty. The engine knows none.

   <!-- story: tavern -->
   ```yaml
   id: settings
   deeds: { mercy: Mercy, trickery: Trickery, theft: Theft }
   ---
   id: state.trust
   summary: How much somebody trusts somebody else.
   name: Trust
   owner: pair
   kind: number
   range: [-50, 50]
   steps: [{ id: trusts, name: Trusts you, from: 10, until: 6 }]
   ---
   id: character.monk
   summary: A monk on his way home.
   name: Monk
   dialogue: dialogue.monk
   minds: { state.trust: { mercy: 12, theft: -20 } }
   ---
   id: character.juggler
   summary: A juggler with quick fingers.
   name: Juggler
   minds: { state.trust: { mercy: -2, trickery: 5, theft: 6 } }
   ---
   id: dialogue.monk
   summary: The monk has lost his purse and asks whether somebody has found it.
   voice: character.monk
   start: [{ to: lost-purse }]
   nodes:
     - id: lost-purse
       lines:
         - { id: knows-you, text: I knew that you are a good soul., when: { state: state.trust, of: character.monk, toward: main, step: trusts } }
         - { id: asks, text: Has anybody seen a purse?, when: { none: [{ state: state.trust, of: character.monk, toward: main, step: trusts }] } }
       options:
         - { id: give-it-back, text: Here it is., summary: You gave the monk his purse back., once: ever, deeds: [mercy], to: lost-purse }
         - { id: keep-it, text: No., summary: You kept the purse of the monk., once: ever, deeds: [theft, trickery], to: lost-purse }
         - { id: go-on, text: Good night., leave: true }
   ---
   id: playthrough.two-minds-about-a-purse
   summary: The same deed pleases one and annoys the other.
   do: [{ talk: character.monk, choose: [give-it-back] }]
   expect:
     - { state: state.trust, of: character.monk, toward: main, is: 12 }
     - { state: state.trust, of: character.juggler, toward: main, is: -2 }
   ```

2. An option with `deeds:` needs a `summary`. It says what was done, and players read it as the reason.

3. Somebody else does it, or it happens in a fight: the effect `deed` does the same.

   ```yaml
   # reactions.yaml
   id: reaction.the-prisoner-dies
   summary: Whoever kills the prisoner has to live with what the others think.
   when: { fate: character.prisoner, is: dead }
   effects: [{ deed: cruelty }]
   ```

4. Who hears it: the party on the spot, and everybody of the scene who can act. Whoever waits at home hears nothing, and neither do the dead. To narrow it down, name them at the dialogue: `hears: [character.monk]`. An empty list is a talk between four eyes.

5. To whom they hold it against: `blame: main` in the settings is the main character, whoever talks. `blame: doer` is whoever of the party has done it.

6. Later it can be asked for: `{ happened: deed, with: { deed: mercy }, at-least: 3 }`.

## Check

```sh
pnpm story stamp <folder>
pnpm story check <folder>            # "unknown-deed" if a word is not in the settings
pnpm story why state.trust <folder>
```

## Pitfalls

- `once: ever` for options with deeds, or they can be done without end.
- Not everything is a deed. If a line only means something to one person, use `change:`.
- `change:` and `deeds:` on the same option both count.
- `minds:` moves numbers with `owner: pair` or `owner: character`. A [leaning](add-a-leaning.md) is moved with `do: lean`.
- Characters who are heroes of the party need an entry in the story to mind anything: [connect-a-story-to-real-heroes.md](connect-a-story-to-real-heroes.md).
- Players see nothing of it until the state says so: [show-a-value.md](show-a-value.md).
