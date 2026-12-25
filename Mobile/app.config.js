const { assertProductionEnv, publicHttpsHost } = require('./config/production-env')

// Set by EAS on the build worker, so local runs, tests and preview builds are not checked.
if (process.env.EAS_BUILD_PROFILE === 'production') {
  assertProductionEnv(process.env)
}

// Universal / app links need a public https web origin; changing it needs a new build.
const linkHost = publicHttpsHost(process.env.EXPO_PUBLIC_WEB_URL)

// Source maps are uploaded only with full Sentry credentials; without them a build never fails.
const uploadToSentry = Boolean(
  process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT,
)
if (!uploadToSentry) process.env.SENTRY_DISABLE_AUTO_UPLOAD = 'true'

module.exports = {
  expo: {
    name: 'Jadded',
    slug: 'jadded',
    owner: 'radialprofs-team',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    scheme: 'jadded',
    userInterfaceStyle: 'light',
    newArchEnabled: true,
    splash: {
      image: './assets/splash-icon.png',
      resizeMode: 'contain',
      backgroundColor: '#FFFFFF',
    },
    // iOS permission prompts follow the phone language.
    locales: {
      ar: './locales/ar.json',
      en: './locales/en.json',
    },
    ios: {
      supportsTablet: false,
      bundleIdentifier: 'com.jadded.app',
      usesAppleSignIn: true,
      config: { usesNonExemptEncryption: false },
      infoPlist: { CFBundleAllowMixedLocalizations: true },
      ...(linkHost ? { associatedDomains: [`applinks:${linkHost}`] } : {}),
    },
    android: {
      package: 'com.jadded.app',
      // FCM config for Android push. Provide it as an EAS file secret (GOOGLE_SERVICES_JSON).
      ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#E2F2F1',
      },
      // Photos and videos come from the system picker, which needs no media permission (Play photo policy).
      blockedPermissions: ['android.permission.READ_MEDIA_IMAGES'],
      ...(linkHost
        ? {
            intentFilters: [
              {
                action: 'VIEW',
                autoVerify: true,
                data: [{ scheme: 'https', host: linkHost, pathPrefix: '/listings/' }],
                category: ['BROWSABLE', 'DEFAULT'],
              },
            ],
          }
        : {}),
    },
    web: {
      bundler: 'metro',
      output: 'static',
    },
    plugins: [
      'expo-router',
      // Biometrics are not used, so no Face ID string (it would be English only).
      ['expo-secure-store', { faceIDPermission: false }],
      'expo-apple-authentication',
      [
        'expo-image-picker',
        {
          cameraPermission: 'Jadded uses the camera so you can photograph the items you sell.',
          photosPermission: 'Jadded uses your photos so you can add them to your listings and profile.',
          // Working-proof videos are recorded with sound.
          microphonePermission: 'Jadded uses the microphone so your item videos have sound.',
        },
      ],
      'expo-notifications',
      'expo-video',
      'react-native-compressor',
      ...(uploadToSentry
        ? [
            [
              '@sentry/react-native/expo',
              { organization: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT },
            ],
          ]
        : []),
      ...(process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME
        ? [['@react-native-google-signin/google-signin', { iosUrlScheme: process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME }]]
        : []),
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      // The EAS build profile, reported as the error-reporting environment.
      ...(process.env.EAS_BUILD_PROFILE ? { appEnvironment: process.env.EAS_BUILD_PROFILE } : {}),
      eas: {
        projectId: 'ae91ef48-4445-42e0-b904-cf0bd562313d',
      },
    },
  },
}
