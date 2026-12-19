module.exports = {
  expo: {
    name: 'Jadded',
    slug: 'jadded',
    owner: 'radialprofs-team',
    version: '1.0.0',
    orientation: 'portrait',
    scheme: 'jadded',
    userInterfaceStyle: 'light',
    newArchEnabled: true,
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.jadded.app',
      usesAppleSignIn: true,
    },
    android: {
      package: 'com.jadded.app',
    },
    web: {
      bundler: 'metro',
      output: 'static',
    },
    plugins: [
      'expo-router',
      'expo-localization',
      'expo-secure-store',
      'expo-apple-authentication',
      'expo-image-picker',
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
