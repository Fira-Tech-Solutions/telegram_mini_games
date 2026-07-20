import { Module } from '@nestjs/common';
import { DepositsWithdrawalsService } from './deposits-withdrawals.service';
import { DepositsWithdrawalsController } from './deposits-withdrawals.controller';
import { WalletModule } from '../wallet/wallet.module';
import { ConfigModule } from '../config/config.module';
import { SmsGatewayModule } from '../sms-gateway/sms-gateway.module';

@Module({
  imports: [WalletModule, ConfigModule, SmsGatewayModule],
  providers: [DepositsWithdrawalsService],
  controllers: [DepositsWithdrawalsController],
  exports: [DepositsWithdrawalsService],
})
export class DepositsWithdrawalsModule {}
