import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Paths here are relative to this file.
export default defineConfig({
  schema: 'schema.prisma',
  migrations: { path: 'migrations' },
  datasource: { url: process.env.USERS_DATABASE_URL },
});
