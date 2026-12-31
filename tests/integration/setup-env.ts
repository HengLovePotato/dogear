// Runs before each integration test file imports the app, so config picks up the test database.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://dogear:dogear@localhost:5432/dogear_test';
process.env.SCRYPT_COST_LOG2 = '12'; // fast hashes in tests; production default is 17
process.env.AUTH_RATE_LIMIT = '5';
process.env.COOKIE_SECURE = 'false';
