/** Talks to Ollama, a free app that runs AI models on this computer. Nothing here leaves it. */
import { randomUUID } from 'node:crypto'
import type { Ask, Call, Reply } from './brain.ts'

export const OLLAMA = 'http://127.0.0.1:11434'
const ROOM = 8192

async function* lines(response: Response) {
  if (!response.body) return
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    rest += decoder.decode(value, { stream: true })
    const parts = rest.split('\n')
    rest = parts.pop() ?? ''
    for (const part of parts) if (part.trim()) yield JSON.parse(part) as Record<string, unknown>
  }
  if (rest.trim()) yield JSON.parse(rest) as Record<string, unknown>
}

export function createLocal(base = OLLAMA) {
  async function post(path: string, body: unknown, signal?: AbortSignal) {
    const response = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    })
    if (response.ok) return response
    const said = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(said?.error ?? `Ollama answered with ${response.status}.`)
  }

  return {
    /** The models on this computer, or null when Ollama isn't running. */
    async models() {
      try {
        const response = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(2500) })
        if (!response.ok) return null
        const { models = [] } = (await response.json()) as {
          models?: { name: string; size: number }[]
        }
        return models.map(({ name, size }) => ({ name, size }))
      } catch {
        return null
      }
    },
    async pull(model: string, progress: (part: number) => void, signal: AbortSignal) {
      const sizes = new Map<string, [done: number, total: number]>()
      for await (const line of lines(await post('/api/pull', { model }, signal))) {
        if (line.error) throw new Error(String(line.error))
        if (typeof line.digest !== 'string' || !line.total) continue
        sizes.set(line.digest, [Number(line.completed ?? 0), Number(line.total)])
        let done = 0
        let total = 0
        for (const [one, all] of sizes.values()) {
          done += one
          total += all
        }
        progress(done / total)
      }
    },
    async chat({ model, messages, tools, last, format, signal, text }: Ask): Promise<Reply> {
      const body = {
        model,
        messages: messages.map(({ role, content, tool_calls, tool_name }) => ({
          role,
          content,
          ...(tool_calls
            ? { tool_calls: tool_calls.map((one) => ({ function: one.function })) }
            : {}),
          ...(tool_name ? { tool_name } : {}),
        })),
        stream: true,
        think: false,
        options: { temperature: format ? 0 : 0.3, num_ctx: ROOM },
        ...(tools?.length && !last ? { tools } : {}),
        ...(format ? { format } : {}),
      }
      let content = ''
      const calls: Call[] = []
      for await (const line of lines(await post('/api/chat', body, signal))) {
        if (line.error) throw new Error(String(line.error))
        const { content: piece = '', tool_calls = [] } = (line.message ?? {}) as {
          content?: string
          tool_calls?: Pick<Call, 'function'>[]
        }
        content += piece
        if (piece) text?.(content)
        for (const one of tool_calls) calls.push({ id: randomUUID(), function: one.function })
      }
      return { content, calls }
    },
  }
}

export type Local = ReturnType<typeof createLocal>
