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
    name: 'RadiBoilerplate',
    slug: 'radiboilerplate',
    version: '1.0.0',
    extra: {},
  },
}))

jest.mock('expo-linking', () => ({
  createURL: jest.fn((path = '') => `radiboilerplate://${path}`),
  parse: jest.fn(() => ({ path: '', queryParams: {} })),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  getInitialURL: jest.fn().mockResolvedValue(null),
  openURL: jest.fn().mockResolvedValue(true),
}))
