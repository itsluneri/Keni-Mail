import type { Cloud } from './types.ts'

type Known = {
  title: string
  company: string
  /** Where people make a key. */
  keys: string
  models: { name: string; title: string; note: string }[]
}

/** Companies that can answer in place of a model on this computer. People bring their own key. */
export const CLOUDS: Record<Cloud, Known> = {
  claude: {
    title: 'Claude',
    company: 'Anthropic',
    keys: 'https://platform.claude.com/keys/api-keys',
    models: [
      { name: 'claude-opus-5-6', title: 'Opus 5.6', note: 'best answers' },
      { name: 'claude-sonnet-5-6', title: 'Sonnet 5.6', note: 'half the price' },
      { name: 'claude-haiku-5-5', title: 'Haiku 5.5', note: 'fast, costs very little' },
    ],
  },
  openai: {
    title: 'ChatGPT',
    company: 'OpenAI',
    keys: 'https://platform.openai.com/api-keys',
    models: [
      { name: 'gpt-6.3-astra', title: 'GPT-6.3 Astra', note: 'best answers' },
      { name: 'gpt-6.2-sol', title: 'GPT-6.2 Sol', note: 'a quarter of the price' },
      { name: 'gpt-6-luna', title: 'GPT-6 Luna', note: 'fast, costs very little' },
    ],
  },
}
