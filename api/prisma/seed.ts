import { PrismaClient } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

async function main() {
  // Create test users
  const user1 = await prisma.user.upsert({
    where: { telegramId: BigInt(123456789) },
    update: {},
    create: {
      telegramId: BigInt(123456789),
      username: 'testuser1',
      firstName: 'Test',
      lastName: 'User',
      balance: 1000,
    },
  });

  const user2 = await prisma.user.upsert({
    where: { telegramId: BigInt(987654321) },
    update: {},
    create: {
      telegramId: BigInt(987654321),
      username: 'testuser2',
      firstName: 'Demo',
      lastName: 'Player',
      balance: 500,
    },
  });

  console.log({ user1, user2 });

  // Create platform config
  const configs = [
    { key: 'min_deposit', value: '10' },
    { key: 'max_deposit', value: '10000' },
    { key: 'min_withdraw', value: '50' },
    { key: 'max_withdraw', value: '5000' },
    { key: 'daily_withdraw_limit', value: '10000' },
  ];

  for (const config of configs) {
    await prisma.platformConfig.upsert({
      where: { key: config.key },
      update: { value: config.value },
      create: config,
    });
  }

  console.log('Platform config seeded');

  // Create sample games (empty registry — games plug in later)
  const games = [
    {
      slug: 'coin-flip',
      displayName: 'Coin Flip',
      description: 'Classic heads or tails — 1.95x payout, 5% house edge',
      status: 'active' as const,
      type: 'turn_based' as const,
      sortOrder: 1,
    },
    {
      slug: 'coming-soon',
      displayName: 'Coming Soon',
      description: 'More games arriving soon!',
      status: 'active' as const,
      type: 'turn_based' as const,
      sortOrder: 999,
    },
  ];

  for (const game of games) {
    await prisma.game.upsert({
      where: { slug: game.slug },
      update: {},
      create: game,
    });
  }

  console.log('Games seeded');

  // Create admin user (password: admin123 — change in production!)
  const adminPassword = crypto
    .createHash('sha256')
    .update('admin123')
    .digest('hex');

  await prisma.adminUser.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      password: adminPassword,
      role: 'super_admin',
    },
  });

  console.log('Admin user seeded (admin / admin123)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
