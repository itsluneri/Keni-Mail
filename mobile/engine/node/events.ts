import EventEmitter from 'events/'

export { EventEmitter }
export const once = EventEmitter.once
export const { defaultMaxListeners } = EventEmitter
export default EventEmitter
