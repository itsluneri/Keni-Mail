import Anthropic from '@anthropic-ai/sdk'
import { asking, Down, type Ask, type Mind, type Reply, type Said } from './brain.ts'

const BASE = 'https://api.anthropic.com'
const MOST = 16_000
/** Another Claude answers when the safety check of the first one stops a harmless question. */
const SECOND = 'server-side-fallback-2026-07-01'

type Turn = Anthropic.Beta.BetaMessageParam
type Block = Anthropic.Beta.BetaContentBlockParam

function turnsOf(messages: Said[]) {
  const now = asking(messages)
  const out: Turn[] = []
  messages.forEach((one, at) => {
    if (one.role === 'user') out.push({ role: 'user', content: one.content })
    if (one.role === 'assistant') {
      const content: Block[] =
        at > now && one.raw
          ? (one.raw as Block[])
          : [
              ...(one.content.trim() ? [{ type: 'text' as const, text: one.content }] : []),
              ...(one.tool_calls ?? []).map((call) => ({
                type: 'tool_use' as const,
                id: call.id,
                name: call.function.name,
                input: call.function.arguments,
              })),
            ]
      if (content.length) out.push({ role: 'assistant', content })
    }
    if (one.role === 'tool') {
      const result: Block = {
        type: 'tool_result',
        tool_use_id: one.tool_id ?? '',
        content: one.content,
        ...(one.bad ? { is_error: true } : {}),
      }
      const before = out.at(-1)
      if (before?.role === 'user' && Array.isArray(before.content)) before.content.push(result)
      else out.push({ role: 'user', content: [result] })
    }
  })
  return out
}

/** Where a second model took over, only the words of the first one still count. */
function whole(content: Anthropic.Beta.BetaContentBlock[]) {
  const over = content.findLastIndex((one) => one.type === 'fallback')
  return content.filter((one, at) => at >= over || one.type === 'text' || one.type === 'fallback')
}

function plain(error: unknown) {
  if (error instanceof Anthropic.AuthenticationError)
    return new Down('Claude doesn’t accept this key. Add a new one in the settings.')
  if (
    error instanceof Anthropic.PaymentRequiredError ||
    (error instanceof Anthropic.APIError && error.errorCode === 'enforced_spend_limit_reached')
  )
    return new Down('Your Claude account has no credit left or reached its limit.')
  if (error instanceof Anthropic.PermissionDeniedError)
    return new Down('This key may not use this model. Pick another one in the settings.')
  if (error instanceof Anthropic.NotFoundError)
    return new Down('Your key doesn’t have this model. Pick another one in the settings.')
  if (error instanceof Anthropic.RateLimitError)
    return new Down('That was too much at once for Claude. Wait a minute.')
  if (error instanceof Anthropic.APIConnectionError)
    return new Down('Claude can’t be reached. Is the internet working?')
  if (error instanceof Anthropic.InternalServerError)
    return new Down('Claude has too much to do right now. Try again in a minute.')
  if (error instanceof Anthropic.APIError) {
    const said = (error.error as { error?: { message?: string } } | undefined)?.error?.message
    return new Error(said ? `Claude says: ${said}` : 'Claude didn’t understand that.')
  }
  return new Down('The connection to Claude broke off.')
}

export function createClaude(apiKey: string, baseURL = BASE): Mind {
  const client = new Anthropic({
    apiKey,
    authToken: null,
    baseURL,
    logLevel: 'off',
    maxRetries: 2,
    timeout: 180_000,
  })

  async function once(ask: Ask): Promise<Anthropic.Beta.BetaMessage> {
    const { model, messages, tools = [], last, quick, format, signal, text } = ask
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: MOST,
        system: messages.find((one) => one.role === 'system')?.content ?? '',
        messages: turnsOf(messages),
        output_config: {
          effort: quick ? 'low' : 'medium',
          ...(format ? { format: { type: 'json_schema', schema: format } } : {}),
        },
        ...(tools.length
          ? {
              tools: tools.map(({ function: one }) => ({
                name: one.name,
                description: one.description,
                input_schema: one.parameters as Anthropic.Beta.BetaTool.InputSchema,
                eager_input_streaming: true,
              })),
              tool_choice: { type: last ? ('none' as const) : ('auto' as const) },
              cache_control: { type: 'ephemeral' as const },
            }
          : {}),
        ...(model.includes('haiku') ? {} : { betas: [SECOND], fallbacks: 'default' as const }),
      },
      signal ? { signal } : {},
    )
    let soFar = ''
    stream.on('text', (piece) => {
      soFar += piece
      text?.(soFar)
    })
    return stream.finalMessage()
  }

  /** Asks again once when the answer came back broken. Everything else is for the user to know. */
  async function message(ask: Ask) {
    for (let again = false; ; again = true) {
      try {
        const it = await once(ask)
        if (it.stop_reason !== 'schema_enforcement_failed') return it
      } catch (error) {
        if (ask.signal?.aborted) throw error
        const broken = !(error instanceof Anthropic.APIError)
        if (again || !broken) throw plain(error)
        continue
      }
      if (again) throw new Error('Claude’s answer made no sense. Try again.')
    }
  }

  return {
    async check() {
      try {
        await client.models.list({ limit: 1 })
      } catch (error) {
        if (error instanceof Anthropic.AuthenticationError)
          throw new Down('Claude doesn’t accept this key.')
        if (!(error instanceof Anthropic.PermissionDeniedError)) throw plain(error)
      }
    },
    async chat(ask): Promise<Reply> {
      const { content: made, stop_reason: why } = await message(ask)
      if (why === 'refusal') throw new Error('Claude didn’t want to answer that.')
      const content = whole(made)
      const words = content.flatMap((one) => (one.type === 'text' ? [one.text] : []))
      const text = ask.format ? (words.at(-1) ?? '') : words.join('')
      const calls =
        why === 'tool_use'
          ? content.flatMap((one) =>
              one.type === 'tool_use'
                ? [
                    {
                      id: one.id,
                      function: {
                        name: one.name,
                        arguments: one.input as Record<string, unknown>,
                      },
                    },
                  ]
                : [],
            )
          : []
      if (why === 'max_tokens' && (ask.format || !text.trim()))
        throw new Error('The answer got too long.')
      return { content: text, calls, raw: content }
    },
  }
}
