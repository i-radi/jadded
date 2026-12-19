export interface AttributeFieldDef {
  key: string
  labelEn?: string
  labelAr?: string
  type?: string
  required?: boolean
  options?: string[]
}

export type AttributeDraftValue = string | boolean

export function parseAttributeSchema(raw?: string | null): AttributeFieldDef[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    const list = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { fields?: unknown }).fields)
        ? (parsed as { fields: unknown[] }).fields
        : []
    return list.filter(
      (item): item is AttributeFieldDef =>
        typeof item === 'object' && item !== null && typeof (item as { key?: unknown }).key === 'string',
    )
  } catch {
    return []
  }
}

export function deserializeListingAttributes(raw?: string | null): Record<string, AttributeDraftValue> {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, AttributeDraftValue> = {}
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v === null || v === undefined) continue
      if (typeof v === 'boolean') {
        out[k] = v
      } else {
        out[k] = String(v)
      }
    }
    return out
  } catch {
    return {}
  }
}

export function serializeListingAttributes(
  fields: AttributeFieldDef[],
  values: Record<string, AttributeDraftValue>,
): { json: string; invalidNumberKey?: string } {
  const fieldMap = new Map(fields.map((f) => [f.key, f]))
  const out: Record<string, string | number | boolean> = {}

  for (const [key, rawVal] of Object.entries(values)) {
    const field = fieldMap.get(key)
    const type = field?.type?.toLowerCase() ?? 'text'

    if (type === 'boolean') {
      if (typeof rawVal === 'boolean') {
        out[key] = rawVal
      } else if (rawVal === 'true') {
        out[key] = true
      } else if (rawVal === 'false') {
        out[key] = false
      }
      continue
    }

    if (typeof rawVal === 'boolean') {
      out[key] = String(rawVal)
      continue
    }

    const trimmed = rawVal.trim()
    if (!trimmed) continue

    if (type === 'number') {
      const parsed = Number(trimmed)
      if (!Number.isFinite(parsed)) {
        return { json: '{}', invalidNumberKey: key }
      }
      out[key] = parsed
      continue
    }

    out[key] = trimmed
  }

  return { json: JSON.stringify(out) }
}
