const { getSentryExpoConfig } = require('@sentry/react-native/metro')

// Adds the debug ids that tie uploaded source maps to a build; harmless without Sentry settings.
module.exports = getSentryExpoConfig(__dirname, { includeWebReplay: false })
