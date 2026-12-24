import { ApiRequestError } from '@/lib/api/http'
import { registerDevicePushToken, removeDevicePushToken } from '@/lib/services/devices.service'
import { sendWhatsAppOtp, verifyWhatsAppOtp } from '@/lib/services/auth.service'
import {
  boostListing,
  getMySubscription,
  getPaymentOptions,
  getSubscriptionPlans,
  getSubscriptionStatus,
  isPlanPurchasable,
  planDisplayName,
  pollSubscriptionUntilActive,
  startCheckout,
  submitManualProof,
  uploadPaymentProofScreenshot,
} from '@/lib/services/subscriptions.service'

function response(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    text: async () => (body === null ? '' : JSON.stringify(body)),
  } as unknown as Response
}

function mockJson(status: number, body: unknown) {
  return jest.fn().mockResolvedValue(response(status, body))
}

const fail = (code: string) => ({ success: false, error: { code, message: code } })
const lastCall = () => (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }]

describe('subscriptions.service', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('getSubscriptionPlans reads the public plans endpoint without a token', async () => {
    const data = {
      plans: [
        {
          id: 'p-1',
          code: 'starter',
          nameAr: 'بداية',
          nameEn: 'Starter',
          maxActiveListings: 1,
          listingDurationDays: 30,
          monthlyPriceEgp: 0,
          priorityWeight: 0,
          featuredBoostsPerMonth: 0,
        },
        {
          id: 'p-4',
          code: 'pro_unlimited',
          nameAr: 'سوبر بيت',
          nameEn: 'Super Bayt',
          maxActiveListings: null,
          listingDurationDays: 60,
          monthlyPriceEgp: 1200,
          priorityWeight: 30,
          featuredBoostsPerMonth: 5,
        },
      ],
      launchPromo: { enabled: true, planCode: 'home_refresh', endsAt: null },
      singleBoostPriceEgp: 50,
    }
    global.fetch = mockJson(200, { success: true, data })

    const res = await getSubscriptionPlans()

    expect(res).toEqual(data)
    expect(res.plans[1].maxActiveListings).toBeNull()
    const [url, init] = lastCall()
    expect(url).toMatch(/\/api\/subscriptions\/plans$/)
    expect(init.method).toBe('GET')
    expect(init.headers.Authorization).toBeUndefined()
  })

  it('getPaymentOptions reads /api/subscriptions/payment-options', async () => {
    const data = {
      onlineProviders: ['Paymob'],
      manual: {
        methods: ['InstaPay'],
        instaPayAddress: 'jadded@instapay',
        instaPayBeneficiary: 'Jadded',
        vodafoneCashNumber: '',
        reviewSlaTextAr: 'خلال ٢–١٢ ساعة',
        reviewSlaTextEn: 'Within 2–12 hours',
      },
    }
    global.fetch = mockJson(200, { success: true, data })

    await expect(getPaymentOptions()).resolves.toEqual(data)
    expect(lastCall()[0]).toMatch(/\/api\/subscriptions\/payment-options$/)
  })

  it('getMySubscription returns plan, quota, pending state and listing analytics', async () => {
    const data = {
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
      pending: {
        subscriptionId: 's-9',
        planCode: 'home_refresh',
        paymentMethod: 'InstaPay',
        createdAt: '2026-12-01T10:00:00Z',
        manualProofStatus: 'Rejected',
        manualProofNote: 'Screenshot is unreadable',
      },
      analyticsEnabled: false,
      listings: [],
    }
    global.fetch = mockJson(200, { success: true, data })

    const res = await getMySubscription()

    expect(res.pending?.manualProofNote).toBe('Screenshot is unreadable')
    expect(res.analyticsEnabled).toBe(false)
    expect(lastCall()[0]).toMatch(/\/api\/subscriptions\/me$/)
  })

  it('getSubscriptionStatus surfaces SUBSCRIPTION_NOT_FOUND', async () => {
    global.fetch = mockJson(404, fail('SUBSCRIPTION_NOT_FOUND'))

    await expect(getSubscriptionStatus('s-x')).rejects.toMatchObject({ code: 'SUBSCRIPTION_NOT_FOUND' })
    expect(lastCall()[0]).toMatch(/\/api\/subscriptions\/s-x$/)
  })

  it('startCheckout posts planCode and provider and returns the checkout URL', async () => {
    const data = { subscriptionId: 's-1', provider: 'Kashier', checkoutUrl: 'https://pay.example/c/1' }
    global.fetch = mockJson(200, { success: true, data })

    const res = await startCheckout('home_refresh', 'Kashier')

    expect(res).toEqual(data)
    const [url, init] = lastCall()
    expect(url).toMatch(/\/api\/subscriptions\/checkout$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ planCode: 'home_refresh', provider: 'Kashier' })
  })

  it.each([
    [404, 'PLAN_NOT_FOUND'],
    [422, 'PLAN_NOT_PURCHASABLE'],
    [503, 'PAYMENT_PROVIDER_UNAVAILABLE'],
    [502, 'PAYMENT_FAILED'],
  ])('startCheckout keeps the %s %s error code', async (status, code) => {
    global.fetch = mockJson(status, fail(code))

    const attempt = startCheckout('home_refresh', 'Paymob')
    await expect(attempt).rejects.toBeInstanceOf(ApiRequestError)
    await expect(attempt).rejects.toMatchObject({ code })
  })

  it('uploadPaymentProofScreenshot sends one multipart "file" part', async () => {
    const data = { storageKey: 'payment-proofs/u-1/abc.jpg', url: '/media/payment-proofs/u-1/abc.jpg' }
    global.fetch = mockJson(201, { success: true, data })

    const res = await uploadPaymentProofScreenshot({ uri: 'file:///tmp/proof.png', name: 'proof.png', type: 'image/png' })

    expect(res).toEqual(data)
    const [url, init] = lastCall()
    expect(url).toMatch(/\/api\/subscriptions\/manual-proof\/screenshot$/)
    expect(init.method).toBe('POST')
    expect(init.body).toBeInstanceOf(FormData)
    expect(init.headers['Content-Type']).toBeUndefined()
  })

  it('submitManualProof posts the trimmed reference with the uploaded screenshot', async () => {
    const data = { proofId: 'pr-1', subscriptionId: 's-2', status: 'Pending', amountEgp: 150 }
    global.fetch = mockJson(201, { success: true, data })

    const res = await submitManualProof({
      planCode: 'home_refresh',
      method: 'VodafoneCash',
      referenceNumber: '  REF-123  ',
      screenshotStorageKey: 'payment-proofs/u-1/abc.jpg',
      screenshotUrl: '/media/payment-proofs/u-1/abc.jpg',
    })

    expect(res).toEqual(data)
    const [url, init] = lastCall()
    expect(url).toMatch(/\/api\/subscriptions\/manual-proof$/)
    expect(JSON.parse(init.body as string)).toEqual({
      planCode: 'home_refresh',
      method: 'VodafoneCash',
      referenceNumber: 'REF-123',
      screenshotStorageKey: 'payment-proofs/u-1/abc.jpg',
      screenshotUrl: '/media/payment-proofs/u-1/abc.jpg',
    })
  })

  it.each([
    [422, 'PAYMENT_PROOF_REQUIRED'],
    [409, 'DUPLICATE_PAYMENT_REFERENCE'],
    [409, 'PAYMENT_PROOF_ALREADY_PENDING'],
    [503, 'MANUAL_PAYMENT_UNAVAILABLE'],
  ])('submitManualProof keeps the %s %s error code', async (status, code) => {
    global.fetch = mockJson(status, fail(code))

    await expect(
      submitManualProof({
        planCode: 'home_refresh',
        method: 'InstaPay',
        referenceNumber: 'REF-1',
        screenshotStorageKey: 'k',
        screenshotUrl: 'u',
      }),
    ).rejects.toMatchObject({ code })
  })

  it('boostListing posts to /api/listings/{id}/boost', async () => {
    const data = { listingId: 'l-1', isFeatured: true, featuredUntil: '2026-12-31T00:00:00Z', boostsRemaining: 1 }
    global.fetch = mockJson(200, { success: true, data })

    await expect(boostListing('l-1')).resolves.toEqual(data)
    const [url, init] = lastCall()
    expect(url).toMatch(/\/api\/listings\/l-1\/boost$/)
    expect(init.method).toBe('POST')
  })

  it.each([
    [403, 'BOOST_NOT_AVAILABLE'],
    [409, 'LISTING_ALREADY_BOOSTED'],
    [409, 'LISTING_NOT_BOOSTABLE'],
  ])('boostListing keeps the %s %s error code', async (status, code) => {
    global.fetch = mockJson(status, fail(code))

    await expect(boostListing('l-1')).rejects.toMatchObject({ code })
  })

  describe('pollSubscriptionUntilActive', () => {
    const status = (value: string) =>
      response(200, {
        success: true,
        data: { id: 's-1', planCode: 'home_refresh', status: value, paymentMethod: 'Paymob', startsAt: null, endsAt: null },
      })
    const sleep = jest.fn().mockResolvedValue(undefined)

    it('resolves "active" once the webhook has activated the subscription', async () => {
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce(status('PendingPayment'))
        .mockResolvedValueOnce(status('PendingPayment'))
        .mockResolvedValueOnce(status('Active'))

      await expect(pollSubscriptionUntilActive('s-1', { sleep, maxAttempts: 5 })).resolves.toBe('active')
      expect(global.fetch).toHaveBeenCalledTimes(3)
      expect(sleep).toHaveBeenCalledTimes(2)
    })

    it('resolves "timeout" when it is still pending after the last attempt', async () => {
      global.fetch = jest.fn().mockResolvedValue(status('PendingPayment'))

      await expect(pollSubscriptionUntilActive('s-1', { sleep, maxAttempts: 3 })).resolves.toBe('timeout')
      expect(global.fetch).toHaveBeenCalledTimes(3)
    })

    it('resolves "failed" when the subscription was cancelled', async () => {
      global.fetch = jest.fn().mockResolvedValue(status('Cancelled'))

      await expect(pollSubscriptionUntilActive('s-1', { sleep })).resolves.toBe('failed')
      expect(global.fetch).toHaveBeenCalledTimes(1)
    })

    it('keeps polling through a transient request error', async () => {
      global.fetch = jest
        .fn()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(status('Active'))

      await expect(pollSubscriptionUntilActive('s-1', { sleep, maxAttempts: 4 })).resolves.toBe('active')
    })

    it('stops without a request when cancelled', async () => {
      global.fetch = jest.fn()

      await expect(pollSubscriptionUntilActive('s-1', { sleep, isCancelled: () => true })).resolves.toBe('aborted')
      expect(global.fetch).not.toHaveBeenCalled()
    })
  })

  it('planDisplayName and isPlanPurchasable', () => {
    expect(planDisplayName({ nameAr: 'توضيب', nameEn: 'Home Refresh' }, 'ar')).toBe('توضيب')
    expect(planDisplayName({ nameAr: 'توضيب', nameEn: 'Home Refresh' }, 'en')).toBe('Home Refresh')
    expect(isPlanPurchasable({ code: 'starter', monthlyPriceEgp: 0 })).toBe(false)
    expect(isPlanPurchasable({ code: 'home_refresh', monthlyPriceEgp: 150 })).toBe(true)
    expect(isPlanPurchasable({ code: 'home_refresh', monthlyPriceEgp: 0 })).toBe(false)
  })
})

describe('auth.service WhatsApp OTP endpoints', () => {
  const originalFetch = global.fetch

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('sendWhatsAppOtp posts to /api/auth/whatsapp-otp/send', async () => {
    global.fetch = mockJson(200, { success: true, data: { expiresInSeconds: 600, resendAfterSeconds: 60 } })

    await expect(sendWhatsAppOtp()).resolves.toEqual({ expiresInSeconds: 600, resendAfterSeconds: 60 })
    const [url, init] = lastCall()
    expect(url).toMatch(/\/api\/auth\/whatsapp-otp\/send$/)
    expect(init.method).toBe('POST')
  })

  it.each([
    [403, 'PROFILE_PHONE_REQUIRED'],
    [409, 'PHONE_ALREADY_VERIFIED'],
    [429, 'OTP_RATE_LIMITED'],
    [503, 'WHATSAPP_OTP_UNAVAILABLE'],
  ])('sendWhatsAppOtp keeps the %s %s error code', async (status, code) => {
    global.fetch = mockJson(status, fail(code))

    await expect(sendWhatsAppOtp()).rejects.toMatchObject({ code })
  })

  it('verifyWhatsAppOtp posts the code and maps OTP_INVALID_OR_EXPIRED', async () => {
    global.fetch = mockJson(200, { success: true, data: { isPhoneVerified: true } })
    await expect(verifyWhatsAppOtp('123456')).resolves.toEqual({ isPhoneVerified: true })
    const [url, init] = lastCall()
    expect(url).toMatch(/\/api\/auth\/whatsapp-otp\/verify$/)
    expect(JSON.parse(init.body as string)).toEqual({ code: '123456' })

    global.fetch = mockJson(400, fail('OTP_INVALID_OR_EXPIRED'))
    await expect(verifyWhatsAppOtp('000000')).rejects.toMatchObject({ code: 'OTP_INVALID_OR_EXPIRED' })
  })
})

describe('devices.service', () => {
  const originalFetch = global.fetch

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('registerDevicePushToken posts token + platform and tolerates the empty 204', async () => {
    global.fetch = mockJson(204, null)

    await expect(registerDevicePushToken('ExponentPushToken[abc]', 'android')).resolves.toBeUndefined()
    const [url, init] = lastCall()
    expect(url).toMatch(/\/api\/devices\/push-token$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ token: 'ExponentPushToken[abc]', platform: 'android' })
  })

  it('removeDevicePushToken sends DELETE with the token in the body', async () => {
    global.fetch = mockJson(204, null)

    await expect(removeDevicePushToken('ExponentPushToken[abc]')).resolves.toBeUndefined()
    const [url, init] = lastCall()
    expect(url).toMatch(/\/api\/devices\/push-token$/)
    expect(init.method).toBe('DELETE')
    expect(JSON.parse(init.body as string)).toEqual({ token: 'ExponentPushToken[abc]' })
  })
})
