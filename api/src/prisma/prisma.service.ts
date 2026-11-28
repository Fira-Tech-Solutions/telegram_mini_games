import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createHash } from 'crypto';

const DEFAULT_GAMES = [
  {
    slug: 'coin-flip',
    displayName: 'Coin Flip',
    description: 'Classic heads or tails — 1.95x payout, 5% house edge',
    status: 'active' as const,
    type: 'turn_based' as const,
    iconUrl: null,
    sortOrder: 1,
  },
  {
    slug: 'aviator',
    displayName: 'Aviator',
    description: 'Cash out before the plane flies away',
    status: 'active' as const,
    type: 'real_time' as const,
    iconUrl: '/game-icons/aviator-icon.webp',
    sortOrder: 2,
  },
  {
    slug: 'chicken-road',
    displayName: 'Chicken Road',
    description: 'Cross the road step by step for bigger rewards',
    status: 'active' as const,
    type: 'turn_based' as const,
    iconUrl: '/game-icons/chicken-road.webp',
    sortOrder: 3,
  },
  {
    slug: 'bingo',
    displayName: 'Bingo',
    description: 'Match numbers and complete winning patterns',
    status: 'active' as const,
    type: 'turn_based' as const,
    iconUrl: '/game-icons/bingo-icon.webp',
    sortOrder: 4,
  },
  {
    slug: 'spin',
    displayName: 'Spin & Win',
    description: 'Spin the lucky wheel for instant prizes',
    status: 'active' as const,
    type: 'turn_based' as const,
    iconUrl: '/game-icons/spin-icon.webp',
    sortOrder: 5,
  },
];

const DEFAULT_CONFIGS = [
  { key: 'min_deposit', value: '10' },
  { key: 'max_deposit', value: '10000' },
  { key: 'min_withdraw', value: '50' },
  { key: 'max_withdraw', value: '5000' },
  { key: 'daily_withdraw_limit', value: '10000' },
];

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.$connect();
    await this.ensureDefaultData();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  private async ensureDefaultData() {
    try {
      const [gameCount, configCount, adminCount] = await Promise.all([
        this.game.count(),
        this.platformConfig.count(),
        this.adminUser.count(),
      ]);

      if (gameCount === 0) {
        for (const game of DEFAULT_GAMES) {
          await this.game.upsert({
            where: { slug: game.slug },
            update: {},
            create: game,
          });
        }
        this.logger.log(`Seeded ${DEFAULT_GAMES.length} default games`);
      }

      if (configCount === 0) {
        for (const cfg of DEFAULT_CONFIGS) {
          await this.platformConfig.upsert({
            where: { key: cfg.key },
            update: {},
            create: cfg,
          });
        }
        this.logger.log('Seeded default platform config');
      }

      if (adminCount === 0) {
        const defaultAdminPassword = createHash('sha256')
          .update('admin123')
          .digest('hex');
        await this.adminUser.upsert({
          where: { username: 'admin' },
          update: {},
          create: {
            username: 'admin',
            password: defaultAdminPassword,
            role: 'super_admin',
          },
        });
        this.logger.log('Seeded default admin user (admin)');
      }
    } catch (err) {
      this.logger.warn(`Auto-seed skipped: ${(err as Error).message}`);
    }
  }
}
