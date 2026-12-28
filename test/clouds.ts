import { createHash } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'

export type Told = {
  model: string
  key: string
  headers: IncomingMessage['headers']
  body: Record<string, any>
}
export type Reply = {
  text?: string
  calls?: { name: string; arguments: Record<string, unknown> }[]
  /** How it stops, in the company’s own words. */
  stop?: string
  /** An error in place of an answer. */
  status?: number
  code?: string
}

const KEY = /^sk-(ant-)?test-[\w-]{12,}$/
const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('base64url')

async function serve(work: (request: IncomingMessage, response: ServerResponse) => Promise<void>) {
  const server = createServer((request, response) => {
    void work(request, response).catch((error: unknown) => {
      response.statusCode = 400
      response.end(
        JSON.stringify({
          type: 'error',
          error: { type: 'invalid_request_error', message: String((error as Error).message) },
        }),
      )
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const at = server.address()
  return {
    base: `http://127.0.0.1:${typeof at === 'object' && at ? at.port : 0}`,
    async stop() {
      server.closeAllConnections()
      await new Promise((done) => server.close(done))
    },
  }
}

async function bodyOf(request: IncomingMessage) {
  let text = ''
  for await (const chunk of request) text += String(chunk)
  return JSON.parse(text) as Record<string, any>
}

const events = (response: ServerResponse) => {
  response.setHeader('content-type', 'text/event-stream')
  return (type: string, data: object) =>
    response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
}
const pieces = (text: string) => text.match(/\S+\s*/g) ?? []
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** Stands in for Claude, and is as strict: thinking only counts in the talk it came from. */
export async function startClaude(answer: (told: Told) => Reply, pace = 0) {
  const told: Told[] = []
  const checks: string[] = []
  let made = 0
  const seal = ({ system, tools = [] }: Record<string, any>, messages: unknown[]) =>
    hash([system, tools.map((one: { name: string }) => one.name).toSorted(), messages])

  function check(body: Record<string, any>) {
    const messages = body.messages as { role: string; content: any }[]
    if (messages[0]?.role !== 'user') throw new Error('The first message must be from the user.')
    messages.forEach((one, at) => {
      if (one.role !== 'assistant') return
      const blocks = one.content as { type: string; id?: string; signature?: string }[]
      for (const block of blocks)
        if (block.type === 'thinking' && block.signature !== seal(body, messages.slice(0, at)))
          throw new Error('This thinking is from another conversation.')
      const after = messages[at + 1]?.content as { tool_use_id?: string }[] | undefined
      for (const block of blocks)
        if (
          block.type === 'tool_use' &&
          !(Array.isArray(after) && after.some((it) => it.tool_use_id === block.id))
        )
          throw new Error('A tool_use has no tool_result.')
    })
    if ('temperature' in body || 'thinking' in body) throw new Error('Not for this model.')
    if (/haiku/.test(body.model) && body.fallbacks) throw new Error('Haiku has no fallbacks.')
  }

  const server = await serve(async (request, response) => {
    const { authorization = '', 'x-api-key': plain } = request.headers
    const key = String(plain ?? authorization.replace('Bearer ', ''))
    const refuse = (status: number, type: string, message = type) => {
      response.statusCode = status
      response.setHeader('content-type', 'application/json')
      response.setHeader('x-should-retry', 'false')
      response.end(JSON.stringify({ type: 'error', error: { type, message } }))
    }
    if (!KEY.test(key)) return refuse(401, 'authentication_error')
    if (request.url?.startsWith('/v1/models')) {
      checks.push(key)
      response.setHeader('content-type', 'application/json')
      return void response.end(JSON.stringify({ data: [], has_more: false }))
    }
    const body = await bodyOf(request)
    check(body)
    const it = { model: body.model as string, key, headers: request.headers, body }
    told.push(it)
    const { text = '', calls = [], stop, status, code } = answer(it)
    if (status) return refuse(status, code ?? 'api_error')
    const say = events(response)
    say('message_start', {
      message: {
        id: `msg_${++made}`,
        type: 'message',
        role: 'assistant',
        model: body.model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 1 },
      },
    })
    let index = 0
    const block = async (start: object, deltas: object[]) => {
      say('content_block_start', { index, content_block: start })
      for (const delta of deltas) {
        await pause(pace)
        say('content_block_delta', { index, delta })
      }
      say('content_block_stop', { index: index++ })
    }
    await block({ type: 'thinking', thinking: '', signature: '' }, [
      { type: 'signature_delta', signature: seal(body, body.messages) },
    ])
    if (text)
      await block(
        { type: 'text', text: '' },
        pieces(text).map((piece) => ({ type: 'text_delta', text: piece })),
      )
    for (const one of calls)
      await block({ type: 'tool_use', id: `toolu_${++made}`, name: one.name, input: {} }, [
        { type: 'input_json_delta', partial_json: JSON.stringify(one.arguments) },
      ])
    say('message_delta', {
      delta: { stop_reason: stop ?? (calls.length ? 'tool_use' : 'end_turn'), stop_sequence: null },
      usage: { output_tokens: 20 },
    })
    say('message_stop', {})
    response.end()
  })
  return { ...server, told, checks }
}

/** Stands in for OpenAI. Nothing is kept there, so every call has to come with its question. */
export async function startOpenAi(answer: (told: Told) => Reply, pace = 0) {
  const told: Told[] = []
  const checks: string[] = []
  let made = 0

  function check(body: Record<string, any>) {
    const input = body.input as { type?: string; call_id?: string; id?: string }[]
    if (body.store !== false) throw new Error('This would be kept.')
    for (const one of input) {
      const has = (type: string) =>
        input.some((it) => it.type === type && it.call_id === one.call_id)
      if (one.type === 'function_call_output' && !has('function_call'))
        throw new Error('No tool call found for this output.')
      if (one.type === 'function_call' && !has('function_call_output'))
        throw new Error('No tool output found for this call.')
      if (one.type === 'function_call' && one.id && !input.some((it) => it.type === 'reasoning'))
        throw new Error('This call came without its reasoning.')
    }
  }

  const server = await serve(async (request, response) => {
    const key = String(request.headers.authorization ?? '').replace('Bearer ', '')
    const refuse = (status: number, code: string) => {
      response.statusCode = status
      response.setHeader('content-type', 'application/json')
      response.setHeader('x-should-retry', 'false')
      response.end(JSON.stringify({ error: { message: code, type: code, code } }))
    }
    if (!KEY.test(key)) return refuse(401, 'invalid_api_key')
    if (request.url === '/models') {
      checks.push(key)
      response.setHeader('content-type', 'application/json')
      return void response.end(JSON.stringify({ object: 'list', data: [] }))
    }
    const body = await bodyOf(request)
    check(body)
    const it = { model: body.model as string, key, headers: request.headers, body }
    told.push(it)
    const { text = '', calls = [], stop, status, code } = answer(it)
    if (status) return refuse(status, code ?? 'server_error')
    const emit = events(response)
    let sequence_number = 0
    const say = (type: string, data: object) =>
      emit(type, { ...data, sequence_number: sequence_number++ })
    const output: object[] = []
    const answerId = `resp_${++made}`
    const whole = (state: string) => ({
      id: answerId,
      object: 'response',
      created_at: 1,
      status: state,
      model: body.model,
      output,
      error: null,
      incomplete_details: stop ? { reason: stop } : null,
      parallel_tool_calls: true,
      tools: [],
      tool_choice: 'auto',
    })
    say('response.created', { response: { ...whole('in_progress'), output: [] } })
    const add = async (empty: object, full: object, inside?: (at: object) => Promise<void>) => {
      const output_index = output.length
      say('response.output_item.added', { output_index, item: empty })
      await inside?.({ output_index })
      output.push(full)
      say('response.output_item.done', { output_index, item: full })
    }
    const thought = {
      id: `rs_${made}`,
      type: 'reasoning',
      summary: [],
      encrypted_content: hash(body.input),
    }
    await add(thought, thought)
    if (text) {
      const item = { id: `msg_${made}`, type: 'message', role: 'assistant' }
      const part = (words: string) => ({ type: 'output_text', text: words, annotations: [] })
      await add(
        { ...item, status: 'in_progress', content: [] },
        { ...item, status: 'completed', content: [part(text)] },
        async (at) => {
          const here = { ...at, item_id: item.id, content_index: 0 }
          say('response.content_part.added', { ...here, part: part('') })
          for (const delta of pieces(text)) {
            await pause(pace)
            say('response.output_text.delta', { ...here, delta, logprobs: [] })
          }
          say('response.output_text.done', { ...here, text, logprobs: [] })
          say('response.content_part.done', { ...here, part: part(text) })
        },
      )
    }
    for (const one of calls) {
      const id = ++made
      const item = { id: `fc_${id}`, type: 'function_call', call_id: `call_${id}`, name: one.name }
      const words = JSON.stringify(one.arguments)
      await add(
        { ...item, arguments: '', status: 'in_progress' },
        { ...item, arguments: words, status: 'completed' },
        async (at) => {
          const here = { ...at, item_id: item.id }
          say('response.function_call_arguments.delta', { ...here, delta: words })
          say('response.function_call_arguments.done', { ...here, arguments: words })
        },
      )
    }
    const end = stop ? 'incomplete' : 'completed'
    say(`response.${end}`, { response: whole(end) })
    response.end()
  })
  return { ...server, told, checks }
}
