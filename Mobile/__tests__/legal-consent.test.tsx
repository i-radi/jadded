import React from 'react'
import { Linking } from 'react-native'
import { fireEvent, render, waitFor } from '@testing-library/react-native'
import RegisterScreen from '@/app/(auth)/register'
import LegalScreen from '@/app/legal'
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons'
import { TermsGate } from '@/components/legal/TermsGate'
import { AuthProvider } from '@/contexts/AuthContext'
import { I18nProvider } from '@/contexts/I18nContext'
import { PublicConfigProvider } from '@/contexts/PublicConfigContext'
import { clearSession, getSession, saveSession } from '@/lib/api/session'
import { ar } from '@/lib/i18n/ar'
import { en } from '@/lib/i18n/en'
import { setCurrentLanguage } from '@/lib/i18n/language'
import { formatShortDate, toWesternDigits } from '@/lib/utils/format'
import { buildLegalUrl, LEGAL_PAGES } from '@/lib/utils/legal-links'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
}))
jest.mock('@/lib/push/push-notifications', () => ({
  registerPushToken: jest.fn().mockResolvedValue(null),
  unregisterPushToken: jest.fn().mockResolvedValue(undefined),
}))

const originalFetch = global.fetch
const originalWebUrl = process.env.EXPO_PUBLIC_WEB_URL

const reply = (status: number, body: unknown) =>
  ({
    ok: status < 300,
    status,
    headers: new Headers(),
    text: async () => JSON.stringify(body),
  }) as unknown as Response
const ok = (data: unknown) => reply(200, { success: true, data })
const fail = (status: number, code: string) => reply(status, { success: false, error: { code, message: 'raw' } })

function serve(routes: Record<string, () => Response>) {
  const calls: Array<{ key: string; body?: any }> = []
  global.fetch = jest.fn().mockImplementation(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${new URL(url).pathname}`
    calls.push({ key, body: init.body ? JSON.parse(init.body as string) : undefined })
    return routes[key]?.() ?? ok(null)
  })
  return calls
}

const user = { id: 'u-1', email: 'a@b.eg', isEmailVerified: true, requiresProfileCompletion: false }
const signInAs = (extra: object = {}) =>
  saveSession({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 3_600_000, user: { ...user, ...extra } })

const gate = (termsVersion: string | null = '2026-12-25') =>
  render(
    <I18nProvider initialLang="en">
      <PublicConfigProvider initialValue={{ termsVersion }}>
        <AuthProvider>
          <TermsGate />
        </AuthProvider>
      </PublicConfigProvider>
    </I18nProvider>,
  )

beforeEach(async () => {
  jest.clearAllMocks()
  await clearSession()
  setCurrentLanguage('en')
  process.env.EXPO_PUBLIC_WEB_URL = 'https://jadded.eg/'
})

afterAll(() => {
  global.fetch = originalFetch
  process.env.EXPO_PUBLIC_WEB_URL = originalWebUrl
})

describe('legal links', () => {
  it('builds the eight page links in the app language', () => {
    expect(LEGAL_PAGES).toHaveLength(8)
    expect(buildLegalUrl('terms', 'ar')).toBe('https://jadded.eg/terms?lang=ar')
    expect(buildLegalUrl('delete-account', 'en')).toBe('https://jadded.eg/delete-account?lang=en')
  })

  it('opens a page from the legal screen, signed out, next to the safety tips', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    const screen = await render(
      <I18nProvider initialLang="ar">
        <LegalScreen />
      </I18nProvider>,
    )

    expect(screen.getByText(ar['legal.safetyTitle'])).toBeTruthy()
    for (const page of LEGAL_PAGES) expect(screen.getByTestId(`legal-link-${page}`)).toBeTruthy()
    await fireEvent.press(screen.getByTestId('legal-link-privacy'))
    expect(open).toHaveBeenCalledWith('https://jadded.eg/privacy?lang=ar')
  })

  it('hides the links when the build has no Web address', async () => {
    delete process.env.EXPO_PUBLIC_WEB_URL
    const screen = await render(
      <I18nProvider initialLang="en">
        <LegalScreen />
      </I18nProvider>,
    )
    expect(screen.queryByTestId('legal-link-terms')).toBeNull()
    expect(screen.queryByText(en['legal.pagesTitle'])).toBeNull()
    expect(screen.getByText(en['legal.safetyTitle'])).toBeTruthy()
  })

  it('mentions crash reporting in the privacy text of both languages', () => {
    expect(en['legal.privacyBody']).toContain('Sentry')
    expect(ar['legal.privacyBody']).toContain('Sentry')
  })
})

describe('acceptance at registration', () => {
  const fill = async (screen: Awaited<ReturnType<typeof render>>) => {
    await fireEvent.changeText(screen.getByLabelText(en['auth.fullName']), 'Sara Ali')
    await fireEvent.changeText(screen.getByLabelText(en['auth.email']), 'sara@jadded.eg')
    await fireEvent.changeText(screen.getByLabelText(en['auth.phone']), '01012345678')
    await fireEvent.changeText(screen.getByLabelText(en['auth.password']), 'Passw0rd!23')
    await fireEvent.press(screen.getByText(en['auth.register']))
  }
  const register = (value: { termsVersion?: string }) =>
    render(
      <I18nProvider initialLang="en">
        <PublicConfigProvider initialValue={value}>
          <RegisterScreen />
        </PublicConfigProvider>
      </I18nProvider>,
    )

  it('sends the version from the public settings', async () => {
    const calls = serve({ 'POST /api/auth/register': () => ok({ requiresEmailVerification: true, email: 'x@y.eg' }) })
    const screen = await register({ termsVersion: '2026-12-25' })
    await fill(screen)

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled())
    expect(calls[0].body.acceptedTermsVersion).toBe('2026-12-25')
  })

  it.each([
    ['TERMS_VERSION_OUTDATED', 409, 'legal.err.versionOutdated'],
    ['TERMS_ACCEPTANCE_REQUIRED', 422, 'legal.err.acceptanceRequired'],
  ] as const)('explains %s', async (code, status, key) => {
    serve({ 'POST /api/auth/register': () => fail(status, code) })
    const screen = await register({ termsVersion: '2025-01-01' })
    await fill(screen)

    await waitFor(() => expect(screen.getByText(en[key])).toBeTruthy())
  })

  it('social sign-in sends the version too', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-client'
    const calls = serve({
      'POST /api/auth/oauth/google': () =>
        ok({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 3_600_000, user }),
    })
    const screen = await render(
      <I18nProvider initialLang="en">
        <PublicConfigProvider initialValue={{ termsVersion: '2026-12-25' }}>
          <SocialAuthButtons />
        </PublicConfigProvider>
      </I18nProvider>,
    )
    await fireEvent.press(screen.getByTestId('google-signin-button'))

    await waitFor(() => expect(calls).toHaveLength(1))
    expect(calls[0].body.acceptedTermsVersion).toBe('2026-12-25')
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
  })
})

describe('TermsGate', () => {
  it('stays hidden for a guest', async () => {
    const calls = serve({})
    const screen = await gate()
    expect(screen.queryByTestId('terms-gate')).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('asks when /me says so, and records the accept', async () => {
    await signInAs()
    const calls = serve({
      'GET /api/auth/me': () => ok({ ...user, requiresTermsAcceptance: true }),
      'POST /api/auth/terms/accept': () => ok({ ...user, requiresTermsAcceptance: false }),
    })
    const screen = await gate()

    await waitFor(() => expect(screen.getByTestId('terms-gate')).toBeTruthy())
    expect(screen.getByTestId('legal-link-terms')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('terms-accept'))

    await waitFor(() => expect(screen.queryByTestId('terms-gate')).toBeNull())
    expect(calls.find((c) => c.key === 'POST /api/auth/terms/accept')?.body).toEqual({ version: '2026-12-25' })
    expect(getSession()?.user?.requiresTermsAcceptance).toBe(false)
  })

  it('does not ask when the account is up to date', async () => {
    await signInAs({ requiresTermsAcceptance: true })
    serve({ 'GET /api/auth/me': () => ok({ ...user, requiresTermsAcceptance: false }) })
    const screen = await gate()

    await waitFor(() => expect(getSession()?.user?.requiresTermsAcceptance).toBe(false))
    expect(screen.queryByTestId('terms-gate')).toBeNull()
  })

  it('stays with a message when the version is outdated', async () => {
    await signInAs({ requiresTermsAcceptance: true })
    serve({
      'GET /api/auth/me': () => fail(500, 'INTERNAL_ERROR'),
      'POST /api/auth/terms/accept': () => fail(409, 'TERMS_VERSION_OUTDATED'),
    })
    const screen = await gate('2025-01-01')

    await fireEvent.press(await screen.findByTestId('terms-accept'))
    await waitFor(() => expect(screen.getByText(en['legal.err.versionOutdated'])).toBeTruthy())
    expect(screen.getByTestId('terms-gate')).toBeTruthy()
  })

  it('logs out instead of accepting', async () => {
    await signInAs({ requiresTermsAcceptance: true })
    const calls = serve({ 'GET /api/auth/me': () => ok({ ...user, requiresTermsAcceptance: true }) })
    const screen = await gate()

    await fireEvent.press(await screen.findByTestId('terms-logout'))

    await waitFor(() => expect(getSession()).toBeNull())
    expect(screen.queryByTestId('terms-gate')).toBeNull()
    expect(calls.some((c) => c.key === 'POST /api/auth/logout')).toBe(true)
    expect(calls.some((c) => c.key === 'POST /api/auth/terms/accept')).toBe(false)
  })
})

describe('TermsGate account deletion', () => {
  const me = { ...user, requiresTermsAcceptance: true, hasPassword: true, linkedProviders: [] }

  it('deletes the account from the gate, and only shows the deletion card meanwhile', async () => {
    await signInAs({ requiresTermsAcceptance: true })
    const calls = serve({ 'GET /api/auth/me': () => ok(me), 'DELETE /api/auth/me': () => ok(null) })
    const screen = await gate()

    await fireEvent.press(await screen.findByTestId('terms-delete'))
    expect(screen.queryByTestId('terms-accept')).toBeNull()
    await fireEvent.press(screen.getByTestId('delete-account-button'))
    await fireEvent.changeText(screen.getByTestId('delete-password-input'), 'Passw0rd!23')
    await fireEvent.press(screen.getByTestId('delete-confirm-password-button'))

    await waitFor(() => expect(getSession()).toBeNull())
    expect(calls.find((c) => c.key === 'DELETE /api/auth/me')?.body).toEqual({ password: 'Passw0rd!23' })
    expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/login')
    expect(screen.queryByTestId('terms-gate')).toBeNull()
  })

  it('goes back to the question without deleting', async () => {
    await signInAs({ requiresTermsAcceptance: true })
    const calls = serve({ 'GET /api/auth/me': () => ok(me) })
    const screen = await gate()

    await fireEvent.press(await screen.findByTestId('terms-delete'))
    await fireEvent.press(screen.getByTestId('terms-delete-back'))

    expect(screen.getByTestId('terms-accept')).toBeTruthy()
    expect(screen.getByTestId('legal-link-delete-account')).toBeTruthy()
    expect(calls.some((c) => c.key === 'DELETE /api/auth/me')).toBe(false)
  })
})

describe('Western digits and Cairo dates', () => {
  it('replaces Arabic-Indic and Persian digits', () => {
    expect(toWesternDigits('٠١٢٣٤٥٦٧٨٩ / ۰۹')).toBe('0123456789 / 09')
  })

  it('formats in both languages with 0-9 only, on the Cairo calendar day', () => {
    // 22:30 UTC is already the next day in Cairo.
    const iso = '2026-01-14T22:30:00Z'
    for (const lang of ['ar', 'en'] as const) {
      const text = formatShortDate(iso, lang)
      expect(text).not.toMatch(/[٠-٩۰-۹]/)
      expect(text).toContain('15')
      expect(text).toContain('2026')
    }
    expect(formatShortDate('nonsense', 'ar')).toBe('nonsense')
  })
})
