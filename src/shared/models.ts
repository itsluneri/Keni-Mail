/** Models that can use tools and fit a normal computer. Sizes as listed on ollama.com. */
export const MODELS = [
  { name: 'bonsai-2:4b', title: 'Small', size: 1_600_000_000, memory: 0 },
  { name: 'bonsai-2:9b', title: 'Medium', size: 3_200_000_000, memory: 14 },
  { name: 'bonsai-2:27b', title: 'Large', size: 8_300_000_000, memory: 30 },
] as const

/** The biggest one that leaves room for everything else on a computer with this much memory. */
export const fitting = (gigabytes: number) =>
  MODELS.findLast((one) => gigabytes >= one.memory)?.name ?? MODELS[0].name

export const gigabytes = (bytes: number) => `${(bytes / 1e9).toFixed(1)} GB`
