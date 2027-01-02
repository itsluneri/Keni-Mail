import all from 'readable-stream'

export const { Readable, Writable, Duplex, Transform, PassThrough, pipeline, finished } = all
export const Stream = all.Stream ?? all
export const promises = all.promises
export default all
