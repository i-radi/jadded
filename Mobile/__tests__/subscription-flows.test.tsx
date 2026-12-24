import React from 'react'
import { act, fireEvent, render, waitFor } from '@testing-library/react-native'
import MySubscriptionScreen from '@/app/subscription/index'
import { WhatsAppOtpModal } from '@/components/auth/WhatsAppOtpModal'
import { I18nProvider } from '@/contexts/I18nContext'
import { ApiRequestError } from '@/lib/api/http'
import { en } from '@/lib/i18n/en'

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() }
jest.mock('expo-router', () => {
  const ReactActual = require('react')
  return {
    useRouter: () => mockRouter,
    useFocusEffect: (cb: () => void) => ReactActual.useEffect(cb, [cb]),
    Redirect: () => null,
  }
})

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ session: { accessToken: 'a', refreshToken: 'r', expiresAt: 0 }, loading: false }),
}))

const mockSend = jest.fn()
const mockVerify = jest.fn()
jest.mock('@/lib/services/auth.service', () => ({
  sendWhatsAppOtp: (...args: unknown[]) => mockSend(...args),
  verifyWhatsAppOtp: (...args: unknown[]) => mockVerify(...args),
}))

const mockGetMySubscription = jest.fn()
jest.mock('@/lib/services/subscriptions.service', () => ({
  ...jest.requireActual('@/lib/services/subscriptions.service'),
  getMySubscription: (...args: unknown[]) => mockGetMySubscription(...args),
  getSubscriptionPlans: jest.fn().mockResolvedValue({
    plans: [
      {
        id: 'p-2',
        code: 'home_refresh',
        nameAr: 'توضيب',
        nameEn: 'Home Refresh',
        maxActiveListings: 5,
        listingDurationDays: 30,
        monthlyPriceEgp: 150,
        priorityWeight: 10,
        featuredBoostsPerMonth: 0,
      },
    ],
    launchPromo: { enabled: false, planCode: null, endsAt: null },
    singleBoostPriceEgp: 50,
  }),
}))

const listing = {
  id: 'l-1',
  title: 'Toshiba Fridge',
  status: 'Approved',
  coverPhotoUrl: null,
  viewCount: 42,
  phoneClickCount: 7,
  whatsAppClickCount: 3,
  isFeatured: true,
  featuredUntil: '2026-12-31T00:00:00Z',
  expiresAt: '2027-01-20T00:00:00Z',
}

const starter = {
  plan: {
    code: 'starter',
    nameAr: 'بداية',
    nameEn: 'Starter',
    maxActiveListings: 1,
    listingDurationDays: 30,
    priorityWeight: 0,
    featuredBoostsPerMonth: 0,
  },
  source: 'Free',
  subscriptionId: null,
  startsAt: null,
  endsAt: null,
  usedSlots: 1,
  maxSlots: 1,
  remainingSlots: 0,
  boostsRemaining: 0,
  pending: null,
  analyticsEnabled: false,
  listings: [{ ...listing, viewCount: 0, phoneClickCount: 0, whatsAppClickCount: 0 }],
}

const renderEn = (ui: React.ReactElement) => render(<I18nProvider initialLang="en">{ui}</I18nProvider>)

describe('My Subscription screen', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('locks the analytics behind an upgrade prompt on the free plan', async () => {
    mockGetMySubscription.mockResolvedValue(starter)

    const screen = await renderEn(<MySubscriptionScreen />)

    await waitFor(() => expect(screen.getByTestId('subscription-plan-name')).toHaveTextContent('Starter'))
    expect(screen.getByTestId('subscription-analytics-locked')).toBeTruthy()
    expect(screen.getByTestId('subscription-slots')).toHaveTextContent('1 / 1')
    expect(screen.getByTestId('listing-l-1-views')).toHaveTextContent(en['subscription.lockedValue'])

    await fireEvent.press(screen.getByTestId('subscription-unlock'))
    expect(mockRouter.push).toHaveBeenCalledWith('/subscription/pricing')
  })

  it('shows per-listing numbers, unlimited slots and boosts on a paid plan', async () => {
    mockGetMySubscription.mockResolvedValue({
      ...starter,
      plan: { ...starter.plan, code: 'pro_unlimited', nameEn: 'Super Bayt', maxActiveListings: null, featuredBoostsPerMonth: 5 },
      source: 'Subscription',
      subscriptionId: 's-1',
      startsAt: '2026-12-01T00:00:00Z',
      endsAt: '2026-12-31T00:00:00Z',
      usedSlots: 12,
      maxSlots: null,
      remainingSlots: null,
      boostsRemaining: 4,
      analyticsEnabled: true,
      listings: [listing],
    })

    const screen = await renderEn(<MySubscriptionScreen />)

    await waitFor(() => expect(screen.getByTestId('subscription-plan-name')).toHaveTextContent('Super Bayt'))
    expect(screen.queryByTestId('subscription-analytics-locked')).toBeNull()
    expect(screen.getByTestId('subscription-remaining')).toHaveTextContent(en['subscription.unlimited'])
    expect(screen.getByTestId('subscription-boosts')).toHaveTextContent('4')
    expect(screen.getByTestId('listing-l-1-views')).toHaveTextContent('42')
    expect(screen.getByTestId('listing-l-1-phoneClicks')).toHaveTextContent('7')
    expect(screen.getByTestId('listing-l-1-whatsappClicks')).toHaveTextContent('3')
  })

  it('shows the admin note of a rejected proof and lets the seller submit again', async () => {
    mockGetMySubscription.mockResolvedValue({
      ...starter,
      pending: {
        subscriptionId: 's-9',
        planCode: 'home_refresh',
        paymentMethod: 'InstaPay',
        createdAt: '2026-12-20T10:00:00Z',
        manualProofStatus: 'Rejected',
        manualProofNote: 'Screenshot is unreadable',
      },
    })

    const screen = await renderEn(<MySubscriptionScreen />)

    await waitFor(() =>
      expect(screen.getByTestId('subscription-proof-note')).toHaveTextContent('Reviewer note: Screenshot is unreadable'),
    )
    await fireEvent.press(screen.getByTestId('subscription-submit-again'))
    expect(mockRouter.push).toHaveBeenCalledWith('/subscription/checkout?planCode=home_refresh')
  })
})

describe('WhatsAppOtpModal', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSend.mockResolvedValue({ expiresInSeconds: 600, resendAfterSeconds: 60 })
  })

  it('sends a code on open, starts the 60 s countdown and verifies 6 digits', async () => {
    mockVerify.mockResolvedValue({ isPhoneVerified: true })
    const onVerified = jest.fn()

    const screen = await renderEn(<WhatsAppOtpModal visible onClose={jest.fn()} onVerified={onVerified} />)

    await waitFor(() => expect(mockSend).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByText('Resend code in 60s')).toBeTruthy())

    await fireEvent.changeText(screen.getByTestId('phone-otp-input'), '12a34567')
    await fireEvent.press(screen.getByTestId('phone-otp-verify-button'))

    await waitFor(() => expect(mockVerify).toHaveBeenCalledWith('123456'))
    await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1))
  })

  it('shows a localised error for a wrong code', async () => {
    mockVerify.mockRejectedValue(new ApiRequestError('OTP_INVALID_OR_EXPIRED', 'raw'))
    const onVerified = jest.fn()

    const screen = await renderEn(<WhatsAppOtpModal visible onClose={jest.fn()} onVerified={onVerified} />)
    await waitFor(() => expect(mockSend).toHaveBeenCalled())

    await fireEvent.changeText(screen.getByTestId('phone-otp-input'), '000000')
    await fireEvent.press(screen.getByTestId('phone-otp-verify-button'))

    await waitFor(() => expect(screen.getByTestId('phone-otp-error')).toHaveTextContent(en['auth.otpInvalidOrExpired']))
    expect(onVerified).not.toHaveBeenCalled()
  })

  it('treats PHONE_ALREADY_VERIFIED as success', async () => {
    mockSend.mockRejectedValue(new ApiRequestError('PHONE_ALREADY_VERIFIED', 'raw'))
    const onVerified = jest.fn()

    await renderEn(<WhatsAppOtpModal visible onClose={jest.fn()} onVerified={onVerified} />)

    await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1))
  })

  it('offers to complete the profile when no phone number is on file', async () => {
    mockSend.mockRejectedValue(new ApiRequestError('PROFILE_PHONE_REQUIRED', 'raw'))
    const onPhoneMissing = jest.fn()

    const screen = await renderEn(
      <WhatsAppOtpModal visible onClose={jest.fn()} onVerified={jest.fn()} onPhoneMissing={onPhoneMissing} />,
    )

    await waitFor(() => expect(screen.getByTestId('phone-otp-error')).toHaveTextContent(en['phoneOtp.err.phoneRequired']))
    expect(screen.queryByTestId('phone-otp-input')).toBeNull()
    await fireEvent.press(screen.getByTestId('phone-otp-complete-profile-button'))
    expect(onPhoneMissing).toHaveBeenCalledTimes(1)
  })

  it('keeps the entry usable and restarts the countdown when rate limited', async () => {
    mockSend.mockRejectedValue(new ApiRequestError('OTP_RATE_LIMITED', 'raw'))

    const screen = await renderEn(<WhatsAppOtpModal visible onClose={jest.fn()} onVerified={jest.fn()} />)

    await waitFor(() => expect(screen.getByTestId('phone-otp-error')).toHaveTextContent(en['auth.otpRateLimited']))
    expect(screen.getByText('Resend code in 60s')).toBeTruthy()
    expect(screen.getByTestId('phone-otp-input')).toBeTruthy()
    await act(async () => {})
  })
})
