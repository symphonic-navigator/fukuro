# Add a portrait painter

Use this for another service that paints portraits, or for a program on the player's own computer. For a new model of NanoGPT, only step 2 is needed, in its file.

## Files

| File | What to do there |
|---|---|
| `packages/portraits/src/painters/<id>.ts` | The painter: models, prices, requests, replies |
| `packages/portraits/src/painters/index.ts` | Add it to `PAINTERS` |
| `packages/portraits/test/portraits.test.ts` | What is special about it |

The window in the Studio, the key and the sending are done already. `apps/studio/painter-desk.ts` sends every request, on the player's computer and not in the page.

## Steps

1. Look up in the documentation of the service: the address, how a picture is ordered, how a reference picture is sent, what an error looks like, and one request that costs nothing. Read `painter.ts` for the meaning of each field:

   <!-- from: packages/portraits/src/painter.ts -->
   ```ts
   request(order: Order): Request
   /** Reads a good reply. Throws an Error with a sentence for the player if there is no picture in it. */
   read(reply: unknown): Painted
   /** Turns a bad reply into a sentence for the player. */
   problem(status: number, reply: unknown): string
   ```
2. List the models. `priceAfter` is the price for painting after another picture, which keeps a face the same, or `null` if the model can't:

   <!-- from: packages/portraits/src/painters/nanogpt.ts -->
   ```ts
   { id: 'nano-banana-3', name: 'Nano Banana 3', price: 0.036, priceAfter: 0.037, seconds: 15, note: 'Fastest.' },
   ```
3. Write the painter. This one is complete:

   ```ts
   import type { Painter } from '../painter.ts'

   export const EXAMPLE: Painter = {
     id: 'example', name: 'Example', host: 'https://api.example.org', variable: 'EXAMPLE_API_KEY', site: 'https://example.org/keys',
     privacy: 'Your words and pictures go to Example, which deletes them after a day.',
     models: [{ id: 'brush-1', name: 'Brush 1', price: 0.01, priceAfter: null, seconds: 10 }],
     request: ({ model, words }) => ({ path: '/v1/paint', body: { model, prompt: words } }),
     read(raw) {
       const image = (raw as { image?: string } | null)?.image
       if (!image) throw new Error('Example sent no picture.')
       return { picture: `data:image/png;base64,${image}`, cost: null }
     },
     problem: (status) => (status === 401 ? 'Example does not accept the key.' : 'Example could not paint this.'),
     check: { path: '/v1/account', body: {} },
     credit: () => null,
   }
   ```
4. Add it to the list. The Studio uses the first one:

   <!-- from: packages/portraits/src/painters/index.ts -->
   ```ts
   export const PAINTERS: Painter[] = [NANOGPT]
   ```
5. If players should choose between several, give `Easel` in `apps/studio/src/ui/PortraitWindow.tsx` a `Pick` over `PAINTERS`. It already keeps the chosen one in `painterId`.
6. If the service has OAuth with PKCE for programs without a secret, add `signIn`. `nanogpt.ts` shows it.

## Check

- `npx vitest run packages/portraits apps/studio/test/painter.test.ts` passes. The tests under "the painter" run for every painter in the list.
- `EXAMPLE_API_KEY=… pnpm dev`, then open the portrait studio of a hero, **Use a picture**, and paint one picture. This costs money: ask the person first.

## Pitfalls

- Never put a key into the code, into a test, or into a variable that begins with `VITE_`: those end up in the page.
- `privacy` is shown before the first order. Say what the service really keeps, not what its front page says.
- The desk sends the key only to `host`. A picture behind another address is fetched without it, and only over https.
- Ask for an upright picture, 3 by 4 or 5 by 7. Some models only paint squares, and the sides are cut off.
