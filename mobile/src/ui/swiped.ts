let until = 0

/** A finger that swipes something away may be let go over a button. That isn’t a tap. */
export const swiping = () => {
  until = Date.now() + 300
}
export const justSwiped = () => Date.now() < until
