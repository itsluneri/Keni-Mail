const WEEK = 7 * 86_400_000

export const hasLeft = (left: number, last: number) => left > 0 && last < left + WEEK
