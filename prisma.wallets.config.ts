import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/wallets/schema.prisma',
  migrations: { path: 'prisma/wallets/migrations' },
  datasource: { url: process.env.WALLETS_DATABASE_URL },
});
