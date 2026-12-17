import { ar } from '@/lib/i18n/ar'
import { en } from '@/lib/i18n/en'

describe('i18n translations parity', () => {
  it('has matching non-empty EN and AR keys', () => {
    const enKeys = Object.keys(en).sort()
    const arKeys = Object.keys(ar).sort()

    expect(arKeys).toEqual(enKeys)

    for (const key of enKeys) {
      expect((en as Record<string, string>)[key].trim().length).toBeGreaterThan(0)
      expect((ar as Record<string, string>)[key].trim().length).toBeGreaterThan(0)
    }
  })
})
