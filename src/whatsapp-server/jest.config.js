module.exports = {
  testEnvironment: 'node',
  rootDir: '../..',
  roots: ['<rootDir>/tests', '<rootDir>/src/whatsapp-server'],
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  modulePaths: ['<rootDir>/src/whatsapp-server/node_modules'],
  collectCoverageFrom: [
    'src/whatsapp-server/app.js',
    '!src/whatsapp-server/index.js',
    '!**/node_modules/**',
  ],
  coverageDirectory: '<rootDir>/coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  verbose: true,
  testTimeout: 10000,
};
