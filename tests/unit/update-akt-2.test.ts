// AKT-2: PowerShell reads the typographic U+2018–U+201B as a single quote – a path with them must stay one literal.
import { expect, it } from 'vitest'
import { psLiteral } from '../../src/main/update/apply'

it('AKT-2: psLiteral podwaja też typograficzne apostrofy U+2018–U+201B', () => {
  expect(psLiteral('C:\\Jana\u2019s\\FI.exe')).toBe("'C:\\Jana\u2019\u2019s\\FI.exe'")
  expect(psLiteral("'\u2018\u2019\u201A\u201B")).toBe("'''\u2018\u2018\u2019\u2019\u201A\u201A\u201B\u201B'")
  // Double quotes are not single ones: as they are.
  expect(psLiteral('a\u201Cb\u201Dc"')).toBe("'a\u201Cb\u201Dc\"'")
})
