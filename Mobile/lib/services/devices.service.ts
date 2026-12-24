import { callApi } from '@/lib/api/http'

export type PushPlatform = 'ios' | 'android'

/** Upsert by token: a token moves to the signed-in user. The API answers 204. */
export async function registerDevicePushToken(token: string, platform: PushPlatform): Promise<void> {
  await callApi('/api/devices/push-token', {
    method: 'POST',
    body: { token, platform },
  })
}

/** Idempotent; the API answers 204. */
export async function removeDevicePushToken(token: string): Promise<void> {
  await callApi('/api/devices/push-token', {
    method: 'DELETE',
    body: { token },
  })
}
