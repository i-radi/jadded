const { assertProductionEnv } = require('./config/production-env')

// Set by EAS on the build worker, so local runs, tests and preview builds are not checked.
if (process.env.EAS_BUILD_PROFILE === 'production') {
  assertProductionEnv(process.env)
}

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
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.jadded.app',
      usesAppleSignIn: true,
    },
    android: {
      package: 'com.jadded.app',
      // FCM config for Android push. Provide it as an EAS file secret (GOOGLE_SERVICES_JSON).
      ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#E2F2F1',
      },
    },
    web: {
      bundler: 'metro',
      output: 'static',
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      'expo-apple-authentication',
      ['expo-image-picker', { microphonePermission: false }],
      'expo-notifications',
      ...(process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME
        ? [['@react-native-google-signin/google-signin', { iosUrlScheme: process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME }]]
        : []),
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      eas: {
        projectId: 'ae91ef48-4445-42e0-b904-cf0bd562313d',
      },
    },
  },
}
