-- Runs once, when the Postgres volume is first created. `app` is created by POSTGRES_DB.
-- app_test: API test suite (npm test). app_e2e: the API that Playwright starts for web e2e tests.
CREATE DATABASE app_test OWNER app;
CREATE DATABASE app_e2e OWNER app;
