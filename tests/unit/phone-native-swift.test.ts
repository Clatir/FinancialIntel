// The iPhone's own plugin (`ios/App/App/FiNative.swift`) is built only by CI's `ios` job: here the names – every method the web app
// calls is on the plugin's list (a missing one is „not implemented” at run time) and exported to Objective-C, and the file is in
// the Xcode project (1.29.0, T3 – no new Swift file).
import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('FiNative.swift ma każdą metodę, którą woła aplikacja – na liście wtyczki i jako @objc', () => {
  const swift = readFileSync('ios/App/App/FiNative.swift', 'utf8')
  const ts = readFileSync('src/mobile/native.ts', 'utf8')
  const wanted = [...ts.slice(ts.indexOf('interface FiNativePlugin'), ts.indexOf('interface PickedImage')).matchAll(/^ {2}(\w+)\(/gm)].map((m) => m[1]!)
  expect(wanted).toEqual(['secretGet', 'secretSet', 'secretRemove', 'pickImage'])
  for (const m of wanted) {
    expect(swift, m).toContain(`CAPPluginMethod(name: "${m}", returnType: CAPPluginReturnPromise)`)
    expect(swift, m).toMatch(new RegExp(`@objc func ${m}\\(_ call: CAPPluginCall\\)`))
  }
})

it('projekt Xcode zna każdy plik Swift aplikacji', () => {
  const project = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8')
  for (const file of readdirSync('ios/App/App').filter((f) => f.endsWith('.swift'))) expect(project, file).toMatch(new RegExp(`${file.replace('.', '\\.')} in Sources`))
})
