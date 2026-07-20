import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthService } from './admin-auth.service';
import { AuditLogController } from './audit-log.controller';
import { AuditLogService } from './audit-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminOverviewController } from './admin-overview.controller';
import { AdminOverviewService } from './admin-overview.service';
import { AdminTransactionsController } from './admin-transactions.controller';
import { AdminTransactionsService } from './admin-transactions.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AdminLedgerController } from './admin-ledger.controller';
import { AdminLedgerService } from './admin-ledger.service';
import { AdminGamesController } from './admin-games.controller';
import { AdminGamesService } from './admin-games.service';
import { AdminSmsController } from './admin-sms.controller';
import { AdminSmsService } from './admin-sms.service';
import { AdminConfigController } from './admin-config.controller';
import { AdminConfigService } from './admin-config.service';
import { WalletModule } from '../wallet/wallet.module';
import { DepositsWithdrawalsModule } from '../deposits-withdrawals/deposits-withdrawals.module';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: '4h' },
      }),
      inject: [ConfigService],
    }),
    WalletModule,
    DepositsWithdrawalsModule,
  ],
  controllers: [
    AdminAuthController,
    AuditLogController,
    AdminOverviewController,
    AdminTransactionsController,
    AdminUsersController,
    AdminLedgerController,
    AdminGamesController,
    AdminSmsController,
    AdminConfigController,
  ],
  providers: [
    AdminAuthService,
    AuditLogService,
    PrismaService,
    AdminOverviewService,
    AdminTransactionsService,
    AdminUsersService,
    AdminLedgerService,
    AdminGamesService,
    AdminSmsService,
    AdminConfigService,
  ],
  exports: [AdminAuthService, AuditLogService, JwtModule],
})
export class AdminModule {}
