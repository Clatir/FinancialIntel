// Graph's errors in Polish (adapted from RD src/mobile/sync/graph.ts @ 2dd542cf – `graphErrorText`): the sync line of the phone, its
// screens and the reader of ICTTJ's folder never show Graph's own English text („Access denied”, „Insufficient Space Available”) – it goes
// to the console. And `Retry-After` as an HTTP date (RD c69aee02): the scheduler gets OneDrive's wait whatever form it has.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient, GraphError, graphErrorText } from '../../src/mobile/sync/graph'
import type { Http, HttpResponse } from '../../src/mobile/sync/http'
import { MIRROR, SyncEngine, absOf } from '../../src/mobile/sync/engine'
import { SyncScheduler } from '../../src/mobile/sync/scheduler'
import { FakeDrive } from './fakeGraph'

const FOLDER = 'FinancialIntel'
const REC = 'goals/g1.json'
const record = (note: string) => `${JSON.stringify({ id: 'g1', name: note })}\n`

/** Graph's answer of an error, its text in English as the real OneDrive writes it. */
const graphAnswer = (status: number, code: string, message: string, headers: Record<string, string> = {}): HttpResponse => ({
  status,
  headers: { 'content-type': 'application/json', ...headers },
  json: { error: { code, message } }
})

/** No English word of Graph's texts – the brand aside. */
const ENGLISH = /\b(access|denied|insufficient|space|available|locked|resource|quota|error|the|is)\b/i

describe('graphErrorText – co użytkownik czyta z błędu OneDrive', () => {
  it('403 / 507 (i pełny dysk innym statusem) / 423: polskie zdania, bez angielskiego tekstu Graph', () => {
    const denied = new GraphError(403, 'accessDenied', 'Access denied')
    const full = new GraphError(507, 'insufficientStorage', 'Insufficient Space Available')
    const quota = new GraphError(403, 'quotaLimitReached', 'The quota limit was reached')
    const locked = new GraphError(423, 'resourceLocked', 'The resource you are attempting to access is locked')
    expect(graphErrorText(denied)).toBe('OneDrive odmówił dostępu – sprawdź, czy folder jest dalej udostępniony temu kontu.')
    expect(graphErrorText(full)).toBe('Brak miejsca na OneDrive – zwolnij miejsce, a zmiany pójdą same.')
    expect(graphErrorText(quota)).toBe('Brak miejsca na OneDrive – zwolnij miejsce, a zmiany pójdą same.')
    expect(graphErrorText(locked)).toBe('Plik jest zablokowany na OneDrive (otwarty gdzie indziej) – telefon spróbuje ponownie.')
    for (const e of [denied, full, quota, locked]) {
      expect(graphErrorText(e)).not.toContain(e.message)
      expect(graphErrorText(e)).not.toMatch(ENGLISH)
    }
  })

  it('pozostałe statusy: 429, 5xx, 404 / 410, 409, 413, 400, treść niepodana, nieznany', () => {
    expect(graphErrorText(new GraphError(429, 'activityLimitReached', 'Too many requests'))).toBe('OneDrive ogranicza liczbę żądań – telefon spróbuje ponownie za chwilę.')
    expect(graphErrorText(new GraphError(503, 'serviceNotAvailable', 'Service unavailable'))).toBe('OneDrive chwilowo nie działa (błąd 503) – telefon spróbuje ponownie.')
    expect(graphErrorText(new GraphError(404, 'itemNotFound', 'Item not found'))).toBe('Nie ma tego pliku albo folderu na OneDrive.')
    expect(graphErrorText(new GraphError(410, 'gone', 'Plik zniknął z OneDrive.'))).toBe('Nie ma tego pliku albo folderu na OneDrive.')
    expect(graphErrorText(new GraphError(409, 'nameAlreadyExists', 'Name already exists'))).toBe('Na OneDrive jest już plik o tej nazwie.')
    expect(graphErrorText(new GraphError(413, 'requestTooLarge', 'Request too large'))).toBe('Plik jest za duży, by wysłać go na OneDrive.')
    expect(graphErrorText(new GraphError(400, 'invalidRequest', 'Invalid request'))).toBe('OneDrive odrzucił żądanie (błąd 400).')
    expect(graphErrorText(new GraphError(424, 'noDownloadUrl', 'OneDrive nie podał treści pliku.'))).toBe('OneDrive nie podał treści pliku.')
    expect(graphErrorText(new GraphError(418, 'teapot', 'I am a teapot'))).toBe('OneDrive odpowiedział błędem 418.')
  })
})

describe('linia synchronizacji telefonu (harmonogram): po polsku, angielski tekst Graph tylko w konsoli', () => {
  let drive: FakeDrive
  let vfs: Vfs
  /** The answer the next delta / upload meets instead of the fake OneDrive (null – the fake answers). */
  let deltaAnswer: HttpResponse | null
  let uploadAnswer: HttpResponse | null
  let warn: ReturnType<typeof vi.spyOn>

  const http: Http = async (req) => {
    const path = new URL(req.url).pathname
    if (deltaAnswer && /\/delta$/.test(path)) return deltaAnswer
    if (uploadAnswer && req.method === 'PUT') return uploadAnswer
    return drive.http(req)
  }

  async function scheduler(): Promise<{ engine: SyncEngine; sched: SyncScheduler }> {
    const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
    const engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id })
    await engine.init()
    await engine.pull()
    return { engine, sched: new SyncScheduler(engine, { backoffMs: [3_600_000] }) }
  }

  beforeEach(async () => {
    drive = new FakeDrive()
    drive.put(`${FOLDER}/fi.json`, '{"settings":{}}')
    drive.put(`${FOLDER}/${REC}`, record('a'))
    vfs = new Vfs(new MemoryPersistence(), { synced: (p) => p.startsWith(`${MIRROR}/`) })
    await vfs.load()
    useVfs(vfs)
    deltaAnswer = null
    uploadAnswer = null
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })
  afterEach(() => vi.restoreAllMocks())

  it('folder przestał być udostępniony (403 na liście zmian): „OneDrive odmówił dostępu…”, nie „OneDrive: Access denied”', async () => {
    const { sched } = await scheduler()
    deltaAnswer = graphAnswer(403, 'accessDenied', 'Access denied')
    await sched.syncNow()
    expect(sched.status.state).toBe('error')
    expect(sched.status.message).toBe('OneDrive odmówił dostępu – sprawdź, czy folder jest dalej udostępniony temu kontu.')
    expect(sched.status.message).not.toMatch(ENGLISH)
    expect(warn.mock.calls.flat().join(' ')).toContain('Access denied')
    await sched.stop()
  })

  it('pełny OneDrive przy wysyłaniu (507 quotaLimitReached): „Brak miejsca na OneDrive…”', async () => {
    const { sched } = await scheduler()
    await vfs.writeFile(absOf(REC), record('telefon'))
    uploadAnswer = graphAnswer(507, 'quotaLimitReached', 'Insufficient Space Available')
    await sched.syncNow()
    expect(sched.status.state).toBe('error')
    expect(sched.status.message).toBe('Brak miejsca na OneDrive – zwolnij miejsce, a zmiany pójdą same.')
    expect(warn.mock.calls.flat().join(' ')).toContain('Insufficient Space Available')
    await sched.stop()
  })
})

describe('Retry-After jako data HTTP', () => {
  afterEach(() => vi.useRealTimers())

  it('429 z datą za 300 s: błąd niesie 300 s czekania (wcześniej żadnego); data miniona – brak', async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 21, 10, 0, 0), toFake: ['Date'] })
    const graph = (retryAfter: string) =>
      new GraphClient({
        http: async () => graphAnswer(429, 'activityLimitReached', 'Too many requests', { 'retry-after': retryAfter }),
        token: async () => 'token',
        renew: async () => false,
        base: 'https://graph.test/v1.0',
        retries: 0,
        sleep: async () => undefined
      })
    const ahead = await graph('Mon, 21 Dec 2026 10:05:00 GMT')
      .me()
      .catch((x: unknown) => x)
    expect(ahead).toBeInstanceOf(GraphError)
    expect(ahead).toMatchObject({ status: 429, retryAfterMs: 300_000 })
    const past = await graph('Mon, 21 Dec 2026 09:55:00 GMT')
      .me()
      .catch((x: unknown) => x)
    expect(past).toMatchObject({ status: 429, retryAfterMs: null })
    const seconds = await graph('300')
      .me()
      .catch((x: unknown) => x)
    expect(seconds).toMatchObject({ status: 429, retryAfterMs: 300_000 })
  })
})
