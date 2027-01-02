import { useLayoutEffect, type RefObject } from 'react'
import { store } from './store.ts'

const room = store({ writing: 0 })

/** How much room the mail that is being written takes at the bottom, in pixels. */
export const written = () => room.get().writing
export const writes = (px: number) => px !== written() && room.save({ writing: px })

/** For what makes room for it. Only that hears of it. Said to the whole list, every new line in a mail would have
    the browser work out the look of all the others again. */
export function useRoom(box: RefObject<HTMLElement | null>, there: boolean) {
  useLayoutEffect(() => {
    if (!there) return
    const look = () => box.current?.style.setProperty('--writing', `${written()}px`)
    look()
    return room.listen(look)
  }, [there])
}
