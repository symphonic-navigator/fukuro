// Is this a phone? The page around the game and the game itself both ask.

/** The short side of a phone, in CSS pixels. Tablets are larger. */
const PHONE = 500
export const isPhone = (finger: boolean, { width, height }: { width: number; height: number }): boolean => finger && Math.min(width, height) < PHONE
export const onPhone = (): boolean => isPhone(matchMedia('(pointer: coarse)').matches, screen)
