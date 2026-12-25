// The screenshot chosen in the system's photos (1.29.0, T3 – `pickImage.ts` over `FiNative.pickImage`): only where the shell has
// the method (an older one and a browser keep the page's file field), one choice at a time, nothing on closing. The Swift side is
// built only by CI – the names of its methods: `tests/unit/phone-native-swift.test.ts`.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const native = vi.hoisted(() => ({ isNative: true, methods: ['secretGet', 'pickImage'] as string[], pick: async (): Promise<unknown> => ({}), calls: 0 }))

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => native.isNative,
    get PluginHeaders() {
      return [{ name: 'App', methods: [{ name: 'pickImage' }] }, { name: 'FiNative', methods: native.methods.map((name) => ({ name })) }]
    }
  },
  registerPlugin: () => ({ pickImage: () => (native.calls++, native.pick()) })
}))

const { canPickNative, forgetPick, pickNative, pickedFile } = await import('../../src/mobile/pickImage')

beforeEach(() => {
  native.isNative = true
  native.methods = ['secretGet', 'pickImage']
  native.calls = 0
})

const PNG = [0x89, 0x50, 0x4e, 0x47, 0xff, 0x00]

describe('wybór zdjęcia', () => {
  it('systemowe zdjęcia tylko w powłoce, która je ma; starsza i przeglądarka – pole pliku strony', () => {
    expect(canPickNative()).toBe(true)
    native.methods = ['secretGet', 'secretSet', 'secretRemove']
    expect(canPickNative()).toBe(false)
    native.methods = ['pickImage']
    native.isNative = false
    expect(canPickNative()).toBe(false)
  })

  it('zdjęcie to plik strony: bajty, typ i nazwa z rozszerzeniem; zamknięcie bez wyboru – nic', async () => {
    const data = Buffer.from(PNG).toString('base64')
    const f = pickedFile({ data, mime: 'image/png', name: 'IMG_0412' })!
    expect([f.name, f.type, [...new Uint8Array(await f.arrayBuffer())]]).toEqual(['IMG_0412.png', 'image/png', PNG])
    expect(pickedFile({ data, mime: 'image/jpeg' })).toMatchObject({ name: 'Zrzut ekranu.jpg', type: 'image/jpeg' })
    expect(pickedFile({})).toBeNull()
    expect(pickedFile({ data: null })).toBeNull()
  })

  it('jedno okno zdjęć naraz; po zamknięciu i po błędzie można znowu', async () => {
    let close!: (r: unknown) => void
    native.pick = () => new Promise((r) => (close = r))
    const first = pickNative()
    expect(await pickNative()).toBeNull()
    expect(native.calls).toBe(1)
    close({})
    expect(await first).toBeNull()
    native.pick = async () => {
      throw new Error('The photo could not be read')
    }
    await expect(pickNative()).rejects.toThrow()
    native.pick = async () => ({ data: Buffer.from(PNG).toString('base64'), mime: 'image/png' })
    expect((await pickNative())?.name).toBe('Zrzut ekranu.png')
  })

  it('porzucone zdjęcie (iCloud) nie blokuje nowego; gdy przyjdzie, nie zwalnia okna otwartego po nim', async () => {
    const answers: Array<(r: unknown) => void> = []
    native.pick = () => new Promise((r) => answers.push(r))
    const old = pickNative()
    forgetPick()
    const next = pickNative()
    expect(native.calls).toBe(2)
    answers[0]!({})
    await old
    expect(await pickNative()).toBeNull()
    expect(native.calls).toBe(2)
    answers[1]!({ data: Buffer.from(PNG).toString('base64'), mime: 'image/png', name: 'nowy' })
    expect((await next)?.name).toBe('nowy.png')
  })
})
