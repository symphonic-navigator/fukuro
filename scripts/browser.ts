// A browser for the tools that need one. It draws without a graphics chip, so it is slow, but the pictures are right.
import { createRequire } from 'node:module'
import { join } from 'node:path'

export interface Frame { evaluate<T>(script: string): Promise<T> }
export interface Page extends Frame {
  addInitScript(script: string): Promise<void>
  goto(url: string): Promise<unknown>
  waitForFunction(script: string, arg: null, options: { timeout: number }): Promise<unknown>
  waitForTimeout(ms: number): Promise<void>
  screenshot(options: { path: string; type?: 'jpeg' | 'png'; quality?: number; timeout?: number }): Promise<Uint8Array>
  frames(): Frame[]
  on(event: 'pageerror', heard: (error: Error) => void): void
  close(): Promise<void>
}
export interface Browser { newPage(options: object): Promise<Page>; close(): Promise<void> }

export function browser(): Promise<Browser> {
  for (const from of [join(process.cwd(), 'package.json'), '/']) {
    try {
      const { chromium } = createRequire(from)('playwright') as { chromium: { launch(options: { args: string[] }): Promise<Browser> } }
      return chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
    } catch { /* Not there. */ }
  }
  console.error('This needs Playwright and its Chromium, which are not part of the repository: pnpm dlx playwright install chromium, and the package playwright where Node finds it.')
  process.exit(1)
}
