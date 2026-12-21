#!/usr/bin/env node
// The AltStore source of the phone's app (T309): `altstore.json` of a release – AltStore (or SideStore) added once with
// https://github.com/<repo>/releases/latest/download/altstore.json shows each new version and installs its .ipa.
// node scripts/altstore-source.mjs <version> <ipa> <owner/repo> [notes.md] > altstore.json
// adapted from RD scripts/altstore-source.mjs @ 8bdb39a5 (the .ipa read once, its sha256, the notes' fallback)
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const [version, ipa, repo, notesFile] = process.argv.slice(2)
if (!version || !ipa || !repo) {
  console.error('użycie: altstore-source.mjs <wersja> <plik .ipa> <właściciel/repozytorium> [notatki.md]')
  process.exit(1)
}
/** A line that starts a new one in Markdown: a list item or a heading (anything else continues the paragraph). */
const opens = (line) => /^([-*]|\d+\.)\s/.test(line) || line.startsWith('#')

/**
 * The notes as plain text (AltStore shows no Markdown): a paragraph's and a list item's wrapped lines joined (Markdown
 * reads a single line break as a space), the empty lines between paragraphs and each list item on its line kept.
 */
const plain = (md) => {
  const out = []
  for (const raw of md.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim()
    const prev = out.at(-1)
    if (line && prev && !opens(line) && !prev.startsWith('#')) out[out.length - 1] = `${prev} ${line}`
    else out.push(line)
  }
  return out
    .join('\n')
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim()
}
// A version without its section in CHANGELOG gives empty notes: the version's name then, never an empty description.
const notes = (notesFile ? plain(readFileSync(notesFile, 'utf8')) : '') || `Financial Intel ${version}`
// Read once: the size and the hash of the same bytes – AltStore / SideStore checks the downloaded file by `sha256`
// (an .ipa uploaded again with `--clobber`, or broken on the way, never installs unchecked).
const bytes = readFileSync(ipa)
const source = {
  name: 'Financial Intel',
  identifier: 'app.financialintel.source',
  subtitle: 'Osobisty budżet – na telefonie',
  website: `https://github.com/${repo}`,
  apps: [
    {
      name: 'Financial Intel',
      bundleIdentifier: 'app.financialintel.ios',
      developerName: 'Financial Intel',
      subtitle: 'Ten sam budżet co na komputerze (OneDrive)',
      localizedDescription:
        'Osobisty budżet: Pulpit, szybki wpis, Operacje, Plan miesiąca, Cele, Nadchodzące i Powiadomienia. Czyta i zapisuje ten sam folder danych na OneDrive co aplikacja na Windows.',
      iconURL: `https://raw.githubusercontent.com/${repo}/main/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`,
      tintColor: 'e8a33d',
      category: 'utilities',
      versions: [
        {
          version,
          date: new Date().toISOString().slice(0, 10),
          localizedDescription: notes,
          downloadURL: `https://github.com/${repo}/releases/download/v${version}/Financial-Intel.ipa`,
          size: bytes.length,
          sha256: createHash('sha256').update(bytes).digest('hex'),
          minOSVersion: '16.0'
        }
      ],
      appPermissions: { entitlements: [], privacy: {} }
    }
  ],
  news: []
}
process.stdout.write(`${JSON.stringify(source, null, 2)}\n`)
