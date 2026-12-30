import OpenAI from 'openai'
import { toResponseInputItems } from 'openai/lib/responses/ResponseInputItems'
import { asking, Down, type Ask, type Mind, type Said } from './brain.ts'

const BASE = 'https://api.openai.com/v1'
const MOST = 16_000

type Item = OpenAI.Responses.ResponseInputItem
type Made = OpenAI.Responses.ResponseOutputItem

function itemsOf(messages: Said[]) {
  const now = asking(messages)
  return messages.flatMap((one, at): Item[] => {
    if (one.role === 'user') return [{ role: 'user', content: one.content }]
    if (one.role === 'tool')
      return [
        { type: 'function_call_output', call_id: one.tool_id ?? '', output: one.content || '-' },
      ]
    if (one.role === 'system') return []
    if (at > now && one.raw) return toResponseInputItems(one.raw as Made[])
    return [
      ...(one.content.trim() ? [{ role: 'assistant' as const, content: one.content }] : []),
      ...(one.tool_calls ?? []).map((call) => ({
        type: 'function_call' as const,
        call_id: call.id,
        name: call.function.name,
        arguments: JSON.stringify(call.function.arguments),
      })),
    ]
  })
}

function argumentsOf(text: string) {
  try {
    return JSON.parse(text || '{}') as Record<string, unknown>
  } catch {
    return { broken: text }
  }
}

function plain(error: unknown) {
  const code = error instanceof OpenAI.APIError ? error.code : ''
  if (code === 'insufficient_quota') return new Down('Your OpenAI account has no credit left.')
  if (error instanceof OpenAI.AuthenticationError)
    return new Down('OpenAI doesn’t accept this key. Add a new one in the settings.')
  if (error instanceof OpenAI.PermissionDeniedError)
    return new Down('This key may not use this model. Pick another one in the settings.')
  if (error instanceof OpenAI.NotFoundError || code === 'model_not_found')
    return new Down('Your key doesn’t have this model. Pick another one in the settings.')
  if (error instanceof OpenAI.RateLimitError)
    return new Down('That was too much at once for ChatGPT. Wait a minute.')
  if (error instanceof OpenAI.APIConnectionError)
    return new Down('ChatGPT can’t be reached. Is the internet working?')
  if (error instanceof OpenAI.InternalServerError)
    return new Down('ChatGPT has too much to do right now. Try again in a minute.')
  if (error instanceof OpenAI.APIError) {
    const said = (error.error as { message?: string } | undefined)?.message
    return new Error(said ? `ChatGPT says: ${said}` : 'ChatGPT didn’t understand that.')
  }
  return new Down('The connection to ChatGPT broke off.')
}

export function createOpenAi(apiKey: string, baseURL = BASE): Mind {
  const client = new OpenAI({
    apiKey,
    organization: null,
    project: null,
    baseURL,
    logLevel: 'off',
    maxRetries: 2,
    timeout: 180_000,
  })

  async function answer({
    model,
    messages,
    tools = [],
    last,
    quick,
    format,
    signal,
    text,
  }: Ask): Promise<OpenAI.Responses.Response> {
    const stream = client.responses.stream(
      {
        model,
        instructions: messages.find((one) => one.role === 'system')?.content ?? '',
        input: itemsOf(messages),
        max_output_tokens: MOST,
        reasoning: { effort: quick ? 'low' : 'medium' },
        // Nothing is kept at OpenAI, so its reasoning has to travel with the question.
        store: false,
        include: ['reasoning.encrypted_content'],
        ...(format
          ? {
              text: {
                format: { type: 'json_schema', name: 'answer', schema: format, strict: true },
              },
            }
          : {}),
        ...(tools.length
          ? {
              tools: tools.map(({ function: one }) => ({
                type: 'function' as const,
                name: one.name,
                description: one.description,
                parameters: one.parameters as Record<string, unknown>,
                strict: false,
              })),
              tool_choice: last ? ('none' as const) : ('auto' as const),
            }
          : {}),
      },
      signal ? { signal } : {},
    )
    let soFar = ''
    stream.on('response.output_text.delta', ({ delta }) => {
      soFar += delta
      text?.(soFar)
    })
    return stream.finalResponse()
  }

  return {
    async check() {
      try {
        await client.models.list()
      } catch (error) {
        if (error instanceof OpenAI.AuthenticationError)
          throw new Down('OpenAI doesn’t accept this key.')
        if (!(error instanceof OpenAI.PermissionDeniedError)) throw plain(error)
      }
    },
    async chat(ask) {
      const response = await answer(ask).catch((error: unknown) => {
        throw ask.signal?.aborted ? error : plain(error)
      })
      const { status, output, error, incomplete_details: cut } = response
      if (status === 'failed')
        throw new Error(error ? `ChatGPT says: ${error.message}` : 'ChatGPT gave no answer.')
      if (status !== 'completed' && status !== 'incomplete')
        throw new Down('The connection to ChatGPT broke off.')
      const parts = output.flatMap((one) => (one.type === 'message' ? one.content : []))
      if (cut?.reason === 'content_filter' || parts.some((one) => one.type === 'refusal'))
        throw new Error('ChatGPT didn’t want to answer that.')
      const text = parts.flatMap((one) => (one.type === 'output_text' ? [one.text] : [])).join('')
      if (status === 'incomplete' && (ask.format || !text.trim()))
        throw new Error('The answer got too long.')
      const calls =
        status === 'completed'
          ? output.flatMap((one) =>
              one.type === 'function_call'
                ? [
                    {
                      id: one.call_id,
                      function: { name: one.name, arguments: argumentsOf(one.arguments) },
                    },
                  ]
                : [],
            )
          : []
      return { content: text, calls, raw: output }
    },
  }
}
