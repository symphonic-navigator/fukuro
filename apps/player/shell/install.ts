// Adding the game to the home screen. Chromium asks by itself when we let it; Apple needs a guide.
import type { InstallState } from '../wire.ts'

interface PromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
export interface Device { agent: string; touchPoints: number; platform: string; standalone: boolean; framed: boolean }

/** iPads call themselves Macs, but no Mac has several touch points. */
export const isApple = ({ agent, touchPoints, platform }: Device): boolean => /iPhone|iPad|iPod/.test(agent) || (/Mac/.test(platform) && touchPoints > 1)
/** Every browser on an iPhone names itself, apart from Safari. */
export const isSafari = ({ agent }: Device): boolean => /Safari\//.test(agent) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Vivaldi|YaBrowser/.test(agent)
export function installState(device: Device, offered: boolean): InstallState {
  // Inside of somebody else's page there is nothing to install.
  if (device.standalone || device.framed) return 'none'
  if (offered) return 'button'
  return isApple(device) ? 'guide' : 'none'
}
export function thisDevice(): Device {
  return {
    agent: navigator.userAgent, touchPoints: navigator.maxTouchPoints, platform: navigator.platform,
    standalone: ['standalone', 'fullscreen', 'minimal-ui'].some((mode) => matchMedia(`(display-mode: ${mode})`).matches && !document.fullscreenElement) || (navigator as { standalone?: boolean }).standalone === true,
    framed: window.top !== window,
  }
}
export class Installer {
  #offer: PromptEvent | null = null
  constructor(changed: () => void) {
    addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); this.#offer = event as PromptEvent; changed() })
    addEventListener('appinstalled', () => { this.#offer = null; changed() })
  }
  get state(): InstallState { return installState(thisDevice(), this.#offer !== null) }
  async prompt(): Promise<void> {
    const offer = this.#offer
    if (!offer) return
    await offer.prompt()
    await offer.userChoice
    // Every offer works only once. The browser makes a new one when it sees fit.
    this.#offer = null
  }
}
