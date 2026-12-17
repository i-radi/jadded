module.exports = {
  expo: {
    name: 'Jadded',
    slug: 'jadded',
    version: '1.0.0',
    orientation: 'portrait',
    scheme: 'jadded',
    userInterfaceStyle: 'light',
    newArchEnabled: true,
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.jadded.app',
    },
    android: {
      package: 'com.jadded.app',
    },
    web: {
      bundler: 'metro',
      output: 'static',
    },
    plugins: ['expo-router', 'expo-localization', 'expo-secure-store'],
    experiments: {
      typedRoutes: true,
    },
  },
}
