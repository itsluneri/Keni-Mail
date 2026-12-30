/** A page with several steps goes back one of them here. False means there was none. */
export const step: { current: (() => boolean) | null } = { current: null }
