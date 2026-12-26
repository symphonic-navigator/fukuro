# Portraits

*Status: Chris decided on 2026-12-26 that players can use portraits of their own, and that painting them with AI is there from the start. The rest is how it was built.*

## Why

A hero of your own needs a face of your own. In many games that means hunting for a hidden folder, naming files by hand, and copying that folder to every other computer. Here a portrait is a part of the game and travels with it.

## Decisions

| # | Decision | By | Why |
|---|---|---|---|
| 1 | Players bring their own portraits | Chris | See above |
| 2 | Painting with AI from the start, NanoGPT first | Chris | We see at once what is possible |
| 3 | The portrait is in the save and in the scene, pictures included | build | One file is everything. No folder to copy |
| 4 | One picture, 5 by 7, and one square frame over the face | build | Nobody has to cut three sizes by hand |
| 5 | The rules know nothing about portraits | build | They change no number |
| 6 | A picture is named after its bytes | build | The same picture is kept once, wherever it comes from |
| 7 | The painter runs beside the page, not in it | build | The key of the player never reaches the page, a build, or a save |
| 8 | A portrait card is a PNG with the character inside | build | It can be looked at, sent to a friend, and played |

## How it fits together

- **`packages/portraits`** is the shape of a portrait, the looks, the words for a painter, the painters, and the card. It knows neither the browser nor the rules.
- **A portrait** has `picture` (an id), `frame`, `looks` (more pictures of the same face), `wearing` and `words`. A creature of a scene can have one. A fight takes it over and saves it.
- **A look** is a variant such as wounded or marked by hell. Some come by themselves, by the state of the creature, others are chosen.
- **The album** of the Studio keeps the pictures in IndexedDB. `localStorage` is far too small. Files get the pictures written into them.
- **Taking in a picture:** the browser decodes it, turns it upright, cuts it to 5 by 7, scales it to at most 800 by 1120, and writes it anew. So nothing of the original file is left, including the place where a photo was taken.
- **A painter** says where it lives, which models it has and what they cost, and turns an order into a request. `apps/studio/painter-desk.ts` holds the key and sends the request, behind the development server or inside the desktop program.
- **The key** comes from the environment (`NANOGPT_API_KEY`), from signing in (OAuth with PKCE, over an address on this computer), or is pasted in once. It is kept outside of the repository; the desktop program encrypts it with the keyring of the system.
- **What leaves the computer:** the words, and the picture if the face shall stay the same. The window says so before the first order. The name of the hero is not sent.

## Left out

- Painting on a page without a program behind it, such as an artifact. Pictures of one's own work there.
- Finding the face by itself: the frame starts where painted portraits have it, and is dragged.
- Portraits in the repository. Whether pictures made by a model fit the license is open.
- Sending a picture from a phone.
