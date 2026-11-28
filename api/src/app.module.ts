import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { WalletModule } from './wallet/wallet.module';
import { ConfigModule as PlatformConfigModule } from './config/config.module';
import { GamesRegistryModule } from './games-registry/games-registry.module';
import { UsersModule } from './users/users.module';
import { DepositsWithdrawalsModule } from './deposits-withdrawals/deposits-withdrawals.module';
import { UploadsModule } from './uploads/uploads.module';
import { SmsGatewayModule } from './sms-gateway/sms-gateway.module';
import { TelegramModule } from './telegram/telegram.module';
import { BotModule } from './bot/bot.module';
import { CoinFlipModule } from './games/coin-flip/coin-flip.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    HealthModule,
    PrismaModule,
    RedisModule,
    AuthModule,
    WalletModule,
    PlatformConfigModule,
    GamesRegistryModule,
    UsersModule,
    DepositsWithdrawalsModule,
    UploadsModule,
    SmsGatewayModule,
    TelegramModule,
    BotModule,
    CoinFlipModule,
    AnalyticsModule,
    AdminModule,
  ],
})
export class AppModule {}
