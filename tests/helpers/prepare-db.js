import { execSync } from 'node:child_process';

const TEST_DATABASE_SUFFIX = '_test';

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  fail('DATABASE_URL is not set. Create .env.test from .env.test.example');
}

const databaseName = new URL(process.env.DATABASE_URL).pathname.slice(1);

if (!databaseName.endsWith(TEST_DATABASE_SUFFIX)) {
  fail(
    `Refusing to reset database "${databaseName}": ` +
      `a test database name must end with "${TEST_DATABASE_SUFFIX}"`,
  );
}

execSync('npx prisma migrate reset --force', { stdio: 'inherit' });
execSync('node prisma/seed.js', { stdio: 'inherit' });
