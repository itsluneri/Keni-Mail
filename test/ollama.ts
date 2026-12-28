import { createServer } from 'node:http'

type Said = { role: string; content: string; tool_name?: string }
export type Asked = { model: string; messages: Said[]; tools?: unknown[]; format?: unknown }
export type Answer = {
  text?: string
  calls?: { name: string; arguments: Record<string, unknown> }[]
  error?: string
}

/** Stands in for Ollama, the app that runs AI models. */
export async function startOllama({
  models = [] as string[],
  answer,
  pace = 0,
  port = 0,
}: {
  models?: string[]
  answer(asked: Asked): Answer
  pace?: number
  port?: number
}) {
  const asked: Asked[] = []
  const pause = () => new Promise((done) => setTimeout(done, pace))
  const server = createServer((request, response) => {
    void (async () => {
      const say = (it: unknown) => response.write(`${JSON.stringify(it)}\n`)
      if (request.url === '/api/tags')
        return response.end(
          JSON.stringify({ models: models.map((name) => ({ name, size: 3_200_000_000 })) }),
        )
      let body = ''
      for await (const chunk of request) body += String(chunk)
      const it = JSON.parse(body) as Asked
      if (request.url === '/api/pull') {
        say({ status: 'pulling manifest' })
        for (let part = 1; part <= 10 && !response.destroyed; part++) {
          await pause()
          say({ status: 'pulling a', digest: 'a', total: 1000, completed: part * 100 })
        }
        if (response.destroyed) return
        models.push(it.model)
        say({ status: 'success' })
        return response.end()
      }
      asked.push(it)
      const { text = '', calls, error } = answer(it)
      if (error) {
        response.statusCode = 400
        return response.end(JSON.stringify({ error }))
      }
      if (calls)
        say({
          message: {
            role: 'assistant',
            content: '',
            tool_calls: calls.map((one) => ({ function: one })),
          },
        })
      for (const piece of text.match(/\S+\s*/g) ?? []) {
        if (response.destroyed) return
        await pause()
        say({ message: { role: 'assistant', content: piece } })
      }
      say({ message: { role: 'assistant', content: '' }, done: true })
      response.end()
    })().catch(() => response.destroy())
  })
  await new Promise<void>((done) => server.listen(port, '127.0.0.1', done))
  const at = server.address()
  const { port: used } = typeof at === 'object' && at ? at : { port: 0 }
  return {
    base: `http://127.0.0.1:${used}`,
    asked,
    models,
    async stop() {
      server.closeAllConnections()
      await new Promise((done) => server.close(done))
    },
  }
}
