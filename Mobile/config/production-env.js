const REQUIRED_URLS = ['EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_WEB_URL']
const LOCAL_HOST = /^(localhost|.+\.localhost|127\.0\.0\.1|0\.0\.0\.0|10\.0\.2\.2|\[::1\])\.?$/i

function problemWith(value) {
  if (!value || !value.trim()) return 'is missing'
  let url
  try {
    url = new URL(value.trim())
  } catch {
    return 'is not a valid URL'
  }
  if (LOCAL_HOST.test(url.hostname)) return 'points at a local address'
  if (url.protocol !== 'https:') return 'must use https'
  return null
}

/** EXPO_PUBLIC_* values are inlined into the app, so a bad one cannot be fixed after the build. */
function assertProductionEnv(env) {
  const problems = REQUIRED_URLS.flatMap((name) => {
    const problem = problemWith(env[name])
    return problem ? [`${name} ${problem}`] : []
  })
  if (problems.length > 0) {
    throw new Error(
      `Production build blocked: ${problems.join('; ')}. Set the variables in the EAS "production" environment.`,
    )
  }
}

/** The host to claim links for, or `null` for a missing, local, plain-http, IP or ported origin. */
function publicHttpsHost(value) {
  if (problemWith(value)) return null
  const url = new URL(value.trim())
  const isIp = /^[\d.]+$/.test(url.hostname) || url.hostname.startsWith('[')
  return url.port || isIp || !url.hostname.includes('.') ? null : url.hostname
}

module.exports = { assertProductionEnv, publicHttpsHost }
