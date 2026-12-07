/** The database the API test suite uses: TEST_DATABASE_URL, or `app_test` on the dev Postgres (make db). */
export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? `postgres://app:app@localhost:${process.env.DB_DEV_PORT ?? '55432'}/app_test`;
