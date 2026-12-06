// Tests (it/test) whose callback text has no `expect` / `assert` / `toThrow` – candidates for "checks nothing" (helpers may assert).
const ts = require(process.argv[2] + '/node_modules/typescript')
const fs = require('fs'), path = require('path')
const walk = (d) => fs.readdirSync(d).flatMap((f) => { const p = path.join(d, f); return fs.statSync(p).isDirectory() ? walk(p) : [p] })
const dirs = ['tests/unit', 'tests/fs', 'tests/mobile', 'tests/e2e', 'tests/e2e-mobile', 'tests/update']
for (const d of dirs) for (const f of walk(path.join(process.argv[2], d)).filter((f) => /\.(test|spec)\.ts$/.test(f))) {
  const text = fs.readFileSync(f, 'utf8')
  const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true)
  const visit = (n) => {
    if (ts.isCallExpression(n)) {
      const e = n.expression
      const name = ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) ? e.expression.text + '.' + e.name.text : ''
      if (['it', 'test', 'it.skipIf', 'it.runIf'].includes(name) || (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.expression.getText() === 'it')) {
        const cb = n.arguments.find((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a))
        if (cb && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0]) || cb && n.arguments[0] && ts.isNoSubstitutionTemplateLiteral?.(n.arguments[0])) {
          const body = cb.body.getText()
          if (!/\bexpect\b|\bassert\b|toThrow|rejects|\.toBe/.test(body)) {
            const { line } = sf.getLineAndCharacterOfPosition(n.getStart())
            console.log(`${path.relative(process.argv[2], f)}:${line + 1}: ${n.arguments[0].getText().slice(0, 110)}`)
          }
        }
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
}
