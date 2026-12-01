// T563: the decision of the PreToolUse hook `read-guard.mjs` – pure, so the test can check Windows paths on Linux too.
// A Read without `limit` of a large Markdown file in docs/ or of CHANGELOG.md is refused with a hint (Grep by
// identifier, or Read with `limit`); everything else – and anything unexpected – is allowed (fail-open).
import path from 'node:path'

export const LIMIT_BYTES = 100 * 1024

/** Git Bash writes `C:\x` as `/c/x` – back to the Windows form, so it compares with the project root. */
function windowsForm(p) {
  const m = /^\/([a-zA-Z])(\/.*)?$/.exec(p)
  return m ? `${m[1]}:${m[2] ?? '/'}` : p
}

/**
 * The path relative to the project root (with `/`) when `filePath` is a guarded file – `docs/**\/*.md` or
 * `CHANGELOG.md` – otherwise null. `platform` picks the path rules (`win32`: `\` and `/`, letter case ignored).
 */
export function guardedPath(filePath, { root, cwd, platform = process.platform }) {
  if (typeof filePath !== 'string' || filePath === '') return null
  const p = platform === 'win32' ? path.win32 : path.posix
  const raw = platform === 'win32' ? windowsForm(filePath) : filePath
  const abs = p.resolve(cwd || root, raw)
  const rel = p.relative(root, abs).split(p.sep).join('/')
  if (rel === '' || rel.startsWith('../') || rel === '..' || p.isAbsolute(rel)) return null
  const key = platform === 'win32' ? rel.toLowerCase() : rel
  if (key === 'CHANGELOG.md' || (platform === 'win32' && key === 'changelog.md')) return rel
  if (key.startsWith('docs/') && key.toLowerCase().endsWith('.md')) return rel
  return null
}

/**
 * The reason to refuse the Read described by the hook input, or null to allow it. `sizeOf(rel)` gives the file size in
 * bytes (relative to the root) and may throw – a missing file is the Read tool's business, not the hook's.
 */
export function refusal(input, { root, platform = process.platform, sizeOf }) {
  if (!input || input.tool_name !== 'Read') return null
  const args = input.tool_input
  if (!args || typeof args !== 'object') return null
  if (args.limit !== undefined && args.limit !== null) return null
  const rel = guardedPath(args.file_path, { root, cwd: input.cwd, platform })
  if (!rel) return null
  let size
  try {
    size = sizeOf(rel)
  } catch {
    return null
  }
  if (!(size > LIMIT_BYTES)) return null
  const kb = Math.round(size / 1024)
  return (
    `${rel} ma ${kb} KB (limit czytania w całości: ${LIMIT_BYTES / 1024} KB, T563). ` +
    'Szukaj Grepem po identyfikatorze (D…, T…, wersja, B…, AP-…) albo czytaj Read z `limit` (i `offset`); ' +
    'rejestr T: `docs/decyzje-techniczne*.md`, CHANGELOG.md – tylko początek.'
  )
}
