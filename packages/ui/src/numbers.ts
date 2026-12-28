/** A number that is added to something: +3, or −1 with a real minus. */
export const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)
