export const LIMIT_BYTES: number
export function guardedPath(
  filePath: unknown,
  options: { root: string; cwd?: string; platform?: string }
): string | null
export function refusal(
  input: unknown,
  options: { root: string; platform?: string; sizeOf: (rel: string) => number }
): string | null
