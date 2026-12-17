import fs from 'node:fs'
import path from 'node:path'

function collectTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(full))
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

describe('app-wide RTL guardrails', () => {
  it('never uses manual flexDirection row-reverse', () => {
    const root = path.resolve(__dirname, '..')
    const files = [...collectTsFiles(path.join(root, 'app')), ...collectTsFiles(path.join(root, 'components'))]
    const offenders: string[] = []

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      if (content.includes('row-reverse')) {
        offenders.push(path.relative(root, file))
      }
    }

    expect(offenders).toEqual([])
  })
})
