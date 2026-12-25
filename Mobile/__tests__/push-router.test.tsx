import React from 'react'
import { render } from '@testing-library/react-native'
import * as Notifications from 'expo-notifications'
import { PushNotificationRouter } from '@/components/push/PushNotificationRouter'

const mockRouter = { push: jest.fn(), replace: jest.fn() }
let mockPathname = '/'
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname,
}))

const notifications = Notifications as jest.Mocked<typeof Notifications>

/** Renders the router and returns a function that taps a listing push. */
async function mountRouter() {
  await render(<PushNotificationRouter />)
  const listener = notifications.addNotificationResponseReceivedListener.mock.calls[0][0]
  return (identifier: string) =>
    listener({
      notification: { request: { identifier, content: { data: { type: 'listing', event: 'approved' } } } },
    } as never)
}

describe('PushNotificationRouter', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockPathname = '/'
  })

  it('opens My Listings from another screen', async () => {
    const tap = await mountRouter()

    tap('n-1')

    expect(mockRouter.push).toHaveBeenCalledWith('/listings/mine')
    expect(mockRouter.replace).not.toHaveBeenCalled()
  })

  it('does not stack a second copy when My Listings is already open', async () => {
    mockPathname = '/listings/mine'
    const tap = await mountRouter()

    tap('n-2')

    expect(mockRouter.replace).toHaveBeenCalledWith('/listings/mine')
    expect(mockRouter.push).not.toHaveBeenCalled()
  })
})
