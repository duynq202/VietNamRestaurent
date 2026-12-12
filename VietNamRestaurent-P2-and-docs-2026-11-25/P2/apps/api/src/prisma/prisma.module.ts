import { Global, Module } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

export const PRISMA = 'PRISMA';
export type Db = PrismaClient;
/** Interactive-transaction client type. */
export type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

@Global()
@Module({
  providers: [{
    provide: PRISMA,
    useFactory: () => {
      const url = process.env.DATABASE_URL;
      if (!url) throw new Error('DATABASE_URL is required');
      return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
    },
  }],
  exports: [PRISMA],
})
export class PrismaModule {}
