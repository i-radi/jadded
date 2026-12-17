import React from 'react'
import { Text } from 'react-native'
import { render } from '@testing-library/react-native'
import { AuthGuard } from '@/components/AuthGuard'

jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text: RNText } = require('react-native')
    return <RNText testID="redirect">{href}</RNText>
  },
}))

const mockUseAuth = jest.fn()
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}))

describe('AuthGuard', () => {
  it('redirects unauthenticated user to login', async () => {
    mockUseAuth.mockReturnValue({ session: null, loading: false })
    const { getByTestId } = await render(
      <AuthGuard>
        <Text>Protected</Text>
      </AuthGuard>,
    )
    expect(getByTestId('redirect').props.children).toBe('/(auth)/login')
  })

  it('renders children when authenticated', async () => {
    mockUseAuth.mockReturnValue({ session: { accessToken: 'tok' }, loading: false })
    const { getByText } = await render(
      <AuthGuard>
        <Text>Protected</Text>
      </AuthGuard>,
    )
    expect(getByText('Protected')).toBeTruthy()
  })
})
