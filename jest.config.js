module.exports = {
  testEnvironment: 'jsdom',
  watchman: false,
  testPathIgnorePatterns: ['/node_modules/', '/e2e/'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setupTests.ts'],
};
