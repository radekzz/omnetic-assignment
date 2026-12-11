module.exports = {
  // jsdom plus Node's fetch stack, so RTK Query's fetchBaseQuery works (see the environment file).
  testEnvironment: '<rootDir>/src/test/jsdomEnvironment.js',
  watchman: false,
  testPathIgnorePatterns: ['/node_modules/', '/e2e/'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setupTests.ts'],
  moduleNameMapper: {
    '\\.svg(\\?url)?$': '<rootDir>/src/test/fileStub.ts',
    '\\.css$': '<rootDir>/src/test/fileStub.ts',
  },
};
