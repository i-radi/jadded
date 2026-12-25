import { readFileSync } from 'fs'
import path from 'path'

const { assertProductionEnv } = require('../config/production-env')

const valid = {
  EXPO_PUBLIC_API_URL: 'https://api.example.com',
  EXPO_PUBLIC_WEB_URL: 'https://www.example.com',
}

describe('assertProductionEnv', () => {
  it('accepts https public URLs', () => {
    expect(() => assertProductionEnv(valid)).not.toThrow()
  })

  it.each([
    [undefined, 'is missing'],
    ['  ', 'is missing'],
    ['api.example.com', 'is not a valid URL'],
    ['http://api.example.com', 'must use https'],
    ['http://localhost:5000', 'points at a local address'],
    ['https://127.0.0.1', 'points at a local address'],
    ['https://10.0.2.2:5000', 'points at a local address'],
  ])('rejects %p', (value, reason) => {
    for (const name of Object.keys(valid)) {
      expect(() => assertProductionEnv({ ...valid, [name]: value })).toThrow(`${name} ${reason}`)
    }
  })
})

describe('app.config.js', () => {
  const original = process.env

  afterEach(() => {
    process.env = original
  })

  const load = (profile?: string) => {
    process.env = { ...original, EAS_BUILD_PROFILE: profile, EXPO_PUBLIC_API_URL: '', EXPO_PUBLIC_WEB_URL: '' }
    jest.isolateModules(() => require('../app.config'))
  }

  it('blocks a production EAS build without the URLs', () => {
    expect(() => load('production')).toThrow('Production build blocked')
  })

  it.each([undefined, 'preview', 'development'])('does not check the %p profile', (profile) => {
    expect(() => load(profile)).not.toThrow()
  })
})

describe('.env.example', () => {
  it('lists every variable the app reads', () => {
    const example = readFileSync(path.join(__dirname, '..', '.env.example'), 'utf8')
    for (const name of [
      'EXPO_PUBLIC_API_URL',
      'EXPO_PUBLIC_WEB_URL',
      'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
      'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID',
      'EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME',
      'GOOGLE_SERVICES_JSON',
      'EXPO_PUBLIC_SENTRY_DSN',
      'SENTRY_AUTH_TOKEN',
    ]) {
      expect(example).toMatch(new RegExp(`^(# )?${name}=`, 'm'))
    }
  })
})
