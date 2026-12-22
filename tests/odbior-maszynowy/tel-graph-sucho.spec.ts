// Machine acceptance TEL-3: a dry run of the control script `tel-graph-sprawdz.mjs` against the fake OneDrive (the phone's
// E2E server) with ICTTJ's folder where the owner keeps it (D122: `Trading/Journal`, the second level) – the script itself
// works and says what the phone would find; the real OneDrive is the owner's run (Z-2, Q14).
import { execFile } from 'node:child_process'
import { resolve } from 'node:path'
import { expect, test } from '../e2e-mobile/page-errors'
import { seedIctjDock, seedBudget } from '../e2e-mobile/dok-fixture'
import { startPhoneServer } from '../e2e-mobile/server'

test('TEL-3: skrypt kontrolny Graph na atrapie OneDrive – folder ICTTJ „Trading/Journal” znaleziony wyszukiwaniem i przeglądem', async () => {
  const srv = await startPhoneServer()
  try {
    seedBudget(srv.drive)
    seedIctjDock(srv.drive, 'Trading/Journal')
    // Asynchronously: the fake OneDrive answers from this process.
    const run = await new Promise<{ stdout: string; stderr: string; status: number }>((done) => {
      execFile(process.execPath, [resolve(__dirname, 'tel-graph-sprawdz.mjs'), 'atrapa-client-id'], { env: { ...process.env, TEL_GRAPH_BASE: `${srv.url}/v1.0`, TEL_TOKEN: srv.drive.token }, encoding: 'utf8', timeout: 60_000 }, (err, stdout, stderr) =>
        done({ stdout, stderr, status: err ? Number((err as { code?: number }).code ?? 1) : 0 })
      )
    })
    console.log(run.stdout, run.stderr)
    expect(run.stdout).toContain('OK    telefon znalazłby folder ICTTJ wyszukiwaniem (głębokość ≤ 2) – Trading/Journal')
    expect(run.stdout).toContain('OK    przegląd folderów (zapas, gdy wyszukiwanie nic nie da) też znajduje ICTTJ – Trading/Journal')
    expect(run.stdout).toContain('OK    każdy plik ma cTag przy $select')
    expect(run.status).toBe(0)
  } finally {
    await srv.close()
  }
})
