import * as Crypto from 'expo-crypto'

export function createIdempotencyKey(): string {
  return Crypto.randomUUID()
}
