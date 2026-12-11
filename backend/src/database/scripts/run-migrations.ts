import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';

function assertIdentifier(value: string, label: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) {
    throw new Error(`${label} contains unsupported characters.`);
  }
  return value;
}

function databaseSsl(): false | { rejectUnauthorized: true } {
  const host = process.env.DATABASE_HOST;
  const sslFlag = process.env.DATABASE_SSL?.trim().toLowerCase();
  const localHost = !host || host === 'localhost' || host === '127.0.0.1';
  if (sslFlag === 'false') {
    return false;
  }
  if (sslFlag === 'true' || !localHost) {
    return { rejectUnauthorized: true };
  }
  return false;
}

async function ensureSchema(appUser: string): Promise<void> {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 5432),
    username: process.env.DATABASE_USER,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    ssl: databaseSsl(),
    entities: [join(__dirname, '..', '..', '**', '*.entity.js')],
    synchronize: false,
  });
  await dataSource.initialize();
  try {
    const existing = (await dataSource.query(
      `SELECT to_regclass('public."user"') AS name`,
    )) as Array<{ name: string | null }>;
    if (!existing[0]?.name) {
      await dataSource.synchronize();
    }
    const safeAppUser = assertIdentifier(appUser, 'DATABASE_USER');
    await dataSource.query(`GRANT USAGE ON SCHEMA public TO "${safeAppUser}"`);
    await dataSource.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${safeAppUser}"`,
    );
    await dataSource.query(
      `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${safeAppUser}"`,
    );
    await dataSource.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "${safeAppUser}"`,
    );
    await dataSource.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO "${safeAppUser}"`,
    );
  } finally {
    await dataSource.destroy();
  }
}

async function runMigrations(): Promise<void> {
  const appUser = process.env.DATABASE_USER?.trim();
  const migrationUser = process.env.DATABASE_MIGRATION_USER?.trim();
  const migrationPassword = process.env.DATABASE_MIGRATION_PASSWORD ?? '';
  if (!appUser || !migrationUser) {
    throw new Error(
      'DATABASE_USER and DATABASE_MIGRATION_USER must both be set.',
    );
  }
  assertIdentifier(appUser, 'DATABASE_USER');
  assertIdentifier(migrationUser, 'DATABASE_MIGRATION_USER');

  process.env.DATABASE_USER = migrationUser;
  process.env.DATABASE_PASSWORD = migrationPassword;
  process.env.RUN_MIGRATIONS = 'true';
  if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = 'production';
  }

  await ensureSchema(appUser);

  const { AppModule } = await import('../../app.module');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  await app.close();
}

runMigrations().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Migration failed';
  console.error(message);
  process.exit(1);
});
