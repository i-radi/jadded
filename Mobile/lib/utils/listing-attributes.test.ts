import {
  deserializeListingAttributes,
  parseAttributeSchema,
  serializeListingAttributes,
  type AttributeFieldDef,
} from '@/lib/utils/listing-attributes'

describe('listing-attributes helpers', () => {
  const fields: AttributeFieldDef[] = [
    { key: 'brand', type: 'text' },
    { key: 'approxAgeYears', type: 'number', required: true },
    { key: 'repairedBefore', type: 'boolean' },
    { key: 'color', type: 'select', options: ['White', 'Black'] },
  ]

  it('serializes number as JSON number, boolean as JSON boolean, and omits empty optionals', () => {
    const result = serializeListingAttributes(fields, {
      brand: '  Toshiba ',
      approxAgeYears: '3.5',
      repairedBefore: false,
      color: 'White',
    })

    expect(result.invalidNumberKey).toBeUndefined()
    expect(JSON.parse(result.json)).toEqual({
      brand: 'Toshiba',
      approxAgeYears: 3.5,
      repairedBefore: false,
      color: 'White',
    })

    const omitted = serializeListingAttributes(fields, {
      brand: '   ',
      approxAgeYears: '2',
      color: '',
    })
    expect(JSON.parse(omitted.json)).toEqual({ approxAgeYears: 2 })
  })

  it('flags invalid numeric values instead of sending strings', () => {
    const result = serializeListingAttributes(fields, {
      approxAgeYears: 'abc',
    })
    expect(result.invalidNumberKey).toBe('approxAgeYears')
  })

  it('round-trips edit attributes preserving booleans and numbers', () => {
    const schema = parseAttributeSchema(JSON.stringify({ fields }))
    const draft = deserializeListingAttributes(
      JSON.stringify({ approxAgeYears: 4, repairedBefore: true, brand: 'LG' }),
    )
    expect(draft).toEqual({ approxAgeYears: '4', repairedBefore: true, brand: 'LG' })

    const serialized = serializeListingAttributes(schema, draft)
    expect(serialized.invalidNumberKey).toBeUndefined()
    expect(JSON.parse(serialized.json)).toEqual({ approxAgeYears: 4, repairedBefore: true, brand: 'LG' })
  })
})
