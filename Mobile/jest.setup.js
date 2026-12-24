global.IS_REACT_ACT_ENVIRONMENT = true

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

jest.mock('expo', () => ({
  reloadAppAsync: jest.fn(),
}))

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(null),
}))

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => '11111111-1111-1111-1111-111111111111'),
  digestStringAsync: jest.fn().mockResolvedValue('hash'),
}))

jest.mock('expo-constants', () => ({
  expoConfig: {
    name: 'Jadded',
    slug: 'jadded',
    version: '1.0.0',
    extra: {},
  },
}))

jest.mock('expo-linking', () => ({
  createURL: jest.fn((path = '') => `jadded://${path}`),
  parse: jest.fn(() => ({ path: '', queryParams: {} })),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  getInitialURL: jest.fn().mockResolvedValue(null),
  openURL: jest.fn().mockResolvedValue(true),
}))

jest.mock('expo-apple-authentication', () => {
  const React = require('react')
  const { TouchableOpacity, Text } = require('react-native')
  return {
    isAvailableAsync: jest.fn().mockResolvedValue(false),
    signInAsync: jest.fn().mockResolvedValue({
      identityToken: 'mock-apple-id-token',
      fullName: { givenName: 'Jadded', familyName: 'User' },
      email: 'user@example.com',
    }),
    AppleAuthenticationScope: {
      FULL_NAME: 0,
      EMAIL: 1,
    },
    AppleAuthenticationButtonType: {
      SIGN_IN: 0,
      CONTINUE: 1,
      SIGN_UP: 2,
    },
    AppleAuthenticationButtonStyle: {
      WHITE: 0,
      WHITE_OUTLINE: 1,
      BLACK: 2,
    },
    AppleAuthenticationButton: ({ onPress }: { onPress?: () => void }) =>
      React.createElement(
        TouchableOpacity,
        { onPress, testID: 'apple-signin-button' },
        React.createElement(Text, null, 'Sign in with Apple'),
      ),
  }
})

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn().mockResolvedValue(true),
    signIn: jest.fn().mockResolvedValue({
      type: 'success',
      data: { idToken: 'mock-google-id-token' },
    }),
    signOut: jest.fn().mockResolvedValue(null),
  },
  isErrorWithCode: jest.fn((err: unknown) => typeof err === 'object' && err !== null && 'code' in err),
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    IN_PROGRESS: 'IN_PROGRESS',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
}))

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ granted: true, status: 'granted' }),
  requestCameraPermissionsAsync: jest.fn().mockResolvedValue({ granted: true, status: 'granted' }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({ canceled: true, assets: [] }),
  launchCameraAsync: jest.fn().mockResolvedValue({ canceled: true, assets: [] }),
}))

// `__esModule` keeps `import * as Device` live, so a test can flip `isDevice`.
jest.mock('expo-device', () => ({
  __esModule: true,
  isDevice: false,
}))

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: false, canAskAgain: true, status: 'undetermined' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: false, canAskAgain: false, status: 'denied' }),
  getExpoPushTokenAsync: jest.fn().mockResolvedValue({ type: 'expo', data: 'ExponentPushToken[mock]' }),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(null),
  setNotificationHandler: jest.fn(),
  getLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}))

jest.mock('expo-image', () => {
  const React = require('react')
  const { View } = require('react-native')
  return { Image: (props) => React.createElement(View, props) }
})

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: { manipulate: jest.fn() },
}))
