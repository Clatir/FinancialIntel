// Correctness review 22.12.2026 (docs/przeglad-poprawnosci/raport.md): reproduction tests of confirmed bugs, written as
// `it.fails` – they pass while the bug is there. Never part of `npm test` or CI:
//   npx vitest run -c tests/audyt/vitest.config.mts
// Area folders are upper-case (tests/audyt/WAR/…); TEL-*/TSY-* run with the phone's stand-ins for Node (T305).
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { mobileNodeAliases } from '../../scripts/mobile-aliases.mjs'

const root = fileURLToPath(new URL('../..', import.meta.url))

export default defineConfig({
  root,
  resolve: {
    alias: {
      '@shared': resolve(root, 'src/shared'),
      '@renderer': resolve(root, 'src/renderer')
    }
  },
  test: {
    testTimeout: 30000,
    reporters: ['dot'],
    projects: [
      {
        extends: true,
        test: {
          name: 'przeglad',
          include: ['tests/audyt/[A-Z]*/**/*.test.ts'],
          exclude: ['tests/audyt/TEL/**', 'tests/audyt/TSY/**'],
          environment: 'node'
        }
      },
      {
        extends: true,
        resolve: { alias: mobileNodeAliases(root) },
        test: {
          name: 'przeglad-telefon',
          include: ['tests/audyt/TEL/**/*.test.ts', 'tests/audyt/TSY/**/*.test.ts'],
          environment: 'node'
        }
      }
    ]
  }
})
