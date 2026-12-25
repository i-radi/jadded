import React from 'react'
import { Platform, Text } from 'react-native'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import Constants from 'expo-constants'
import { DeleteAccountCard } from '@/components/account/DeleteAccountCard'
import { AppErrorBoundary } from '@/components/ui/Primitives'
import { I18nProvider } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { captureError, initSentry, setErrorReportingUser } from '@/lib/observability/sentry'
import { isExpectedError, scrubBreadcrumb, scrubEvent, scrubText } from '@/lib/observability/scrub'

const mockSentry = { init: jest.fn(), captureException: jest.fn(), setUser: jest.fn() }
jest.mock('@sentry/react-native', () => mockSentry)

const DSN = 'https://public@o0.ingest.sentry.io/1'
const constants = Constants as unknown as { executionEnvironment?: string }
const originalOS = Platform.OS
const setPlatform = (os: string) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os })

beforeEach(() => {
  jest.clearAllMocks()
  delete process.env.EXPO_PUBLIC_SENTRY_DSN
  delete constants.executionEnvironment
  setPlatform(originalOS)
})

describe('scrubbing', () => {
  it.each([
    'mona.ali+x@jadded.eg',
    '01012345678',
    '+201112345678',
    '00201212345678',
    '010 1234 5678',
    '٠١٠١٢٣٤٥٦٧٨',
    '۰۱۵۱۲۳۴۵۶۷۸',
    'eyJhbGciOi.eyJzdWIiOiIx.c2ln-_x',
  ])('removes %s from text', (secret) => {
    const out = scrubText(`failed for ${secret} today`)
    expect(out).not.toContain(secret)
    expect(out).toBe('failed for [Filtered] today')
  })

  it.each([
    ['refreshToken=abc123&x', 'refreshToken=[Filtered]&x'],
    ['code=123456', 'code=[Filtered]'],
    ['{"password":"Passw0rd"}', '{"password":"[Filtered]"}'],
    ['Bearer abc.def', 'Bearer [Filtered]'],
    ['Key (phone_number)=(+201012345678) already exists', 'Key (phone_number)=([Filtered]) already exists'],
    ['GET https://api.jadded.eg/a?email=x@y.com#f failed', 'GET https://api.jadded.eg/a failed'],
  ])('%s', (input, expected) => {
    expect(scrubText(input)).toBe(expected)
  })

  it.each([
    'listing 3f2a1012-3456-7890-abcd-ef0123456789',
    'com.jadded.app@1.0.0+3',
    'HTTP 500 after 20000 ms, error code: INTERNAL_ERROR',
  ])('leaves %s alone', (text) => {
    expect(scrubText(text)).toBe(text)
  })

  it('strips bodies, cookies, query strings, credential headers and user details from an event', () => {
    const clean = scrubEvent({
      event_id: '10123456789abcdef0123456789abcde',
      message: 'mona@jadded.eg',
      user: { id: 'u-1', email: 'mona@jadded.eg', ip_address: '1.2.3.4' },
      request: {
        url: 'https://a.example.com/x?token=1',
        data: { password: 'p' },
        cookies: 'a=b',
        query_string: 'token=1',
        headers: {
          Authorization: 'Bearer x',
          Cookie: 'a=b',
          'X-Jobs-Secret': 's',
          'X-Client-IP': '1.2.3.4',
          'X-Hub-Signature-256': 'h',
          Accept: 'application/json',
        },
      },
      exception: { values: [{ value: 'call 01012345678' }] },
    }) as any

    expect(clean.event_id).toBe('10123456789abcdef0123456789abcde')
    expect(clean.message).toBe('[Filtered]')
    expect(clean.user).toEqual({ id: 'u-1' })
    expect(clean.request.url).toBe('https://a.example.com/x')
    for (const key of ['data', 'cookies', 'query_string']) expect(clean.request).not.toHaveProperty(key)
    expect(clean.request.headers.Accept).toBe('application/json')
    expect(JSON.stringify(clean)).not.toMatch(/Bearer x|1\.2\.3\.4|a=b|01012345678/)
  })

  it('cleans breadcrumbs', () => {
    const clean = scrubBreadcrumb({
      category: 'fetch',
      data: { url: 'https://a.example.com/x?phone=01012345678', body: 'secret', method: 'POST' },
    })
    expect(clean.data).toEqual({ url: 'https://a.example.com/x', method: 'POST' })
  })

  it('ignores offline and expected refusals only', () => {
    expect(isExpectedError(new ApiRequestError('NETWORK_ERROR', 'x'))).toBe(true)
    expect(isExpectedError(new ApiRequestError('VALIDATION_ERROR', 'x'))).toBe(true)
    expect(isExpectedError(new TypeError('Network request failed'))).toBe(true)
    expect(isExpectedError(new ApiRequestError('INTERNAL_ERROR', 'x'))).toBe(false)
    expect(isExpectedError(new TypeError('undefined is not a function'))).toBe(false)
  })
})

describe('error reporting start-up', () => {
  const silent = () => {
    captureError(new Error('x'))
    setErrorReportingUser('u-1')
    expect(mockSentry.captureException).not.toHaveBeenCalled()
    expect(mockSentry.setUser).not.toHaveBeenCalled()
  }

  it.each([
    ['without a DSN', () => {}],
    ['on web', () => setPlatform('web')],
    ['in Expo Go', () => void (constants.executionEnvironment = 'storeClient')],
  ])('is a no-op %s', (name, arrange) => {
    if (name !== 'without a DSN') process.env.EXPO_PUBLIC_SENTRY_DSN = DSN
    arrange()

    expect(initSentry()).toBe(false)
    expect(mockSentry.init).not.toHaveBeenCalled()
    silent()
  })

  it('collects errors only, scrubbed', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = DSN

    expect(initSentry()).toBe(true)

    const options = mockSentry.init.mock.calls[0][0]
    expect(options).toMatchObject({ dsn: DSN, sendDefaultPii: false, enableAutoSessionTracking: false })
    expect(options).not.toHaveProperty('tracesSampleRate')
    expect(options).not.toHaveProperty('replaysOnErrorSampleRate')
    expect(options.beforeSend({ message: 'a@b.co' }, {})).toEqual({ message: '[Filtered]' })
    expect(options.beforeSend({}, { originalException: new ApiRequestError('NETWORK_ERROR', 'x') })).toBeNull()
    setErrorReportingUser('u-1')
    expect(mockSentry.setUser).toHaveBeenCalledWith({ id: 'u-1' })
  })

  it('survives a missing native module', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = DSN
    mockSentry.init.mockImplementationOnce(() => {
      throw new Error('no native module')
    })
    expect(initSentry()).toBe(false)
  })

  it('receives what the error boundary catches', async () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = DSN
    initSentry()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const failure = new Error('render failed')
    function Broken(): React.ReactElement {
      throw failure
    }

    await render(
      <AppErrorBoundary>
        <Broken />
      </AppErrorBoundary>,
    )

    expect(mockSentry.captureException).toHaveBeenCalledWith(failure)
    jest.restoreAllMocks()
  })
})

describe('error reporting build settings', () => {
  const original = process.env
  afterEach(() => {
    process.env = original
  })

  const plugins = (env: Record<string, string>) => {
    process.env = { ...original, SENTRY_AUTH_TOKEN: '', SENTRY_ORG: '', SENTRY_PROJECT: '', ...env }
    delete process.env.SENTRY_DISABLE_AUTO_UPLOAD
    let names: string[] = []
    jest.isolateModules(() => {
      names = require('../app.config').expo.plugins.map((p: unknown) => (Array.isArray(p) ? p[0] : p))
    })
    return names
  }

  it('leaves the plugin out and disables upload without credentials', () => {
    expect(plugins({})).not.toContain('@sentry/react-native/expo')
    expect(process.env.SENTRY_DISABLE_AUTO_UPLOAD).toBe('true')
  })

  it('adds the plugin with full credentials', () => {
    expect(plugins({ SENTRY_AUTH_TOKEN: 't', SENTRY_ORG: 'o', SENTRY_PROJECT: 'p' })).toContain(
      '@sentry/react-native/expo',
    )
    expect(process.env.SENTRY_DISABLE_AUTO_UPLOAD).toBeUndefined()
  })
})

describe('deletion proof by linked providers', () => {
  const open = async (props: { hasPassword: boolean; linkedProviders: Array<'google' | 'apple'> }) => {
    const view = await render(
      <I18nProvider initialLang="en">
        <Text>.</Text>
        <DeleteAccountCard userId="u-1" onDeleted={jest.fn()} onSetPassword={jest.fn()} {...props} />
      </I18nProvider>,
    )
    await fireEvent.press(view.getByTestId('delete-account-button'))
    return view
  }

  beforeEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web'
    ;(AppleAuthentication.isAvailableAsync as jest.Mock).mockResolvedValue(true)
  })
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
  })

  it('offers Apple, not the password, for an Apple-linked account without any device hint', async () => {
    const view = await open({ hasPassword: true, linkedProviders: ['apple'] })

    await waitFor(() => view.getByTestId('delete-confirm-apple-button'))
    expect(view.queryByTestId('delete-password-input')).toBeNull()
    expect(view.queryByTestId('delete-confirm-google-button')).toBeNull()
  })

  it('offers only the linked provider to a social-only account', async () => {
    const view = await open({ hasPassword: false, linkedProviders: ['google'] })

    await waitFor(() => view.getByTestId('delete-confirm-google-button'))
    expect(view.queryByTestId('delete-confirm-apple-button')).toBeNull()
    expect(view.queryByTestId('delete-set-password-button')).toBeNull()
  })

  it('asks only for the password when no Apple account is linked', async () => {
    const view = await open({ hasPassword: true, linkedProviders: [] })

    expect(view.getByTestId('delete-password-input')).toBeTruthy()
    expect(view.queryByTestId('delete-confirm-apple-button')).toBeNull()
  })
})
