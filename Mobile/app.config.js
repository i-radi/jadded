module.exports = {
  expo: {
    name: 'RadiBoilerplate',
    slug: 'radiboilerplate',
    version: '1.0.0',
    orientation: 'portrait',
    scheme: 'radiboilerplate',
    userInterfaceStyle: 'light',
    newArchEnabled: true,
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'com.radi.boilerplate',
    },
    android: {
      package: 'com.radi.boilerplate',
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
