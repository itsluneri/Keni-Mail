import { createContext, useContext } from 'react'

/** False while a page is still coming in. What is heavy to draw waits for that, so nothing stutters. */
export const Landed = createContext(true)
export const useLanded = () => useContext(Landed)
