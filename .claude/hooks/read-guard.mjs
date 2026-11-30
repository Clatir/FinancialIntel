#!/usr/bin/env node
// T563: PreToolUse hook (matcher Read, `.claude/settings.json`). Refuses a Read without `limit` of a docs/**/*.md file or
// of CHANGELOG.md larger than 100 KB. Fail-open: any error – bad JSON, missing file, a path it does not understand –
// ends with exit 0 and no output, so the Read goes on as without the hook.
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { refusal } from './read-guard-lib.mjs'

// The project root from this file's place, not from the working directory (`cd` in a session moves it).
const root = fileURLToPath(new URL('../../', import.meta.url))

let text = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => {
  text += chunk
})
process.stdin.on('end', () => {
  try {
    const reason = refusal(JSON.parse(text), { root, sizeOf: (rel) => statSync(join(root, rel)).size })
    if (reason) {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason }
        })
      )
    }
  } catch {
    // fail-open
  }
  process.exit(0)
})
process.stdin.on('error', () => process.exit(0))
