/** What every AI looks like from inside the app, whether it runs here or at a company. */

export type Call = {
  id: string
  function: { name: string; arguments: Record<string, unknown> }
}

export type Said = {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  tool_calls?: Call[]
  /** The tool that answered, which call it answered, and whether that went wrong. */
  tool_name?: string
  tool_id?: string
  bad?: boolean
  /** The answer as the company sent it. It has to go back unchanged while a question goes on. */
  raw?: unknown
}

export type ToolInfo = {
  type: 'function'
  function: { name: string; description: string; parameters: unknown }
}

export type Ask = {
  model: string
  messages: Said[]
  tools?: ToolInfo[]
  /** No more looking things up: this has to be the answer. */
  last?: boolean
  /** Little thinking is enough. */
  quick?: boolean
  format?: Record<string, unknown>
  signal?: AbortSignal
  /** Gets everything written so far, not only what is new. */
  text?(soFar: string): void
}

export type Reply = { content: string; calls: Call[]; raw?: unknown }

export type Brain = { chat(ask: Ask): Promise<Reply> }

/** An AI at a company, which can also say whether the key is good. */
export type Mind = Brain & { check(): Promise<void> }

/** The company can’t help right now or not with this key, so asking again at once is pointless. */
export class Down extends Error {}

/**
 * Where the question that is being answered starts. Only what comes after it goes back as it came;
 * everything before is told again in plain form.
 */
export const asking = (messages: Said[]) => messages.findLastIndex((one) => one.role === 'user')
