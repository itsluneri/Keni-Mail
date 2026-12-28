/** How Keni Mail runs on this computer. Null means this system decides, so there is no switch. */
export type Running = {
  /** Keeps getting mail after the window is closed. */
  stay: boolean | null
  /** Starts with the computer, without a window. */
  start: boolean | null
  /** Email links open here. */
  mail: boolean | null
}
