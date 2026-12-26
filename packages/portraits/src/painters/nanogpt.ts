// NanoGPT: many models behind one address, paid by the picture. https://docs.nano-gpt.com
import type { Painter } from '../painter.ts'

/** Some models have a twin for painting after a picture. */
const TWIN: Record<string, string> = { 'bytedance/seedream-v5.5': 'bytedance/seedream-v5.5/edit' }
type Reply = { data?: { b64_json?: string; url?: string }[]; cost?: number; error?: unknown; access_token?: string } | null
const kindOf = (base64: string) => (base64.startsWith('/9j/') ? 'jpeg' : base64.startsWith('UklGR') ? 'webp' : 'png')

export const NANOGPT: Painter = {
  id: 'nanogpt',
  name: 'NanoGPT',
  host: 'https://nano-gpt.com',
  variable: 'NANOGPT_API_KEY',
  site: 'https://nano-gpt.com/api',
  privacy: 'Your words go to NanoGPT and from there to the maker of the model, and so does the picture if the face shall stay the same. They may keep both. The name of the hero is not sent.',
  models: [
    { id: 'bytedance/seedream-v5.5', name: 'Seedream 5.5', price: 0.02, priceAfter: 0.028, seconds: 30, note: 'Keeps a face best.' },
    { id: 'nano-banana-3', name: 'Nano Banana 3', price: 0.036, priceAfter: 0.037, seconds: 15, note: 'Fastest.' },
    { id: 'qwen-image-3', name: 'Qwen Image 3', price: 0.03, priceAfter: 0.03, seconds: 60 },
  ],
  request: ({ model, words, after }) => ({
    path: '/api/v1/images',
    body: { model: after ? (TWIN[model] ?? model) : model, prompt: words, n: 1, aspect_ratio: '3:4', resolution: '1k', ...(after ? { input_references: [after] } : {}) },
  }),
  read(raw) {
    const reply = raw as Reply
    const [first] = reply?.data ?? []
    const picture = first?.b64_json ? `data:image/${kindOf(first.b64_json)};base64,${first.b64_json}` : first?.url
    if (!picture) throw new Error('NanoGPT sent no picture. Other words or another model may help.')
    return { picture, cost: typeof reply?.cost === 'number' ? reply.cost : null }
  },
  problem(status, raw) {
    const { error } = (raw ?? {}) as { error?: unknown }
    const said = typeof error === 'string' ? error : typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : ''
    if (status === 401 || status === 403) return 'NanoGPT does not accept the key. Connect again.'
    if (status === 402) return 'There is not enough credit left at NanoGPT, or the limit you set is reached.'
    if (status === 429) return 'NanoGPT asks to wait a moment before the next picture.'
    return `NanoGPT could not paint this${said ? `: ${said.slice(0, 200)}` : ''}.`
  },
  check: { path: '/api/check-balance', body: {} },
  credit(raw) {
    const left = Number((raw as { usd_balance?: unknown } | null)?.usd_balance ?? NaN)
    return Number.isFinite(left) ? left : null
  },
  signIn: {
    authorize: ({ callback, challenge, state }) => `https://nano-gpt.com/auth?${new URLSearchParams({ callback_url: callback, code_challenge: challenge, code_challenge_method: 'S256', scope: 'api.use models.read balance.read', state, client_name: 'Fukuro Studio' })}`,
    exchange: ({ code, verifier }) => ({ path: '/api/v1/auth/keys', body: { grant_type: 'authorization_code', code, code_verifier: verifier } }),
    key(raw) {
      const key = (raw as Reply)?.access_token
      if (!key) throw new Error('NanoGPT sent no key.')
      return key
    },
  },
}
