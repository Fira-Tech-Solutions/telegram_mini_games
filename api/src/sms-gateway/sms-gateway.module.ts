import { Module } from '@nestjs/common';
import { SmsGatewayController } from './sms-gateway.controller';
import { SmsGatewayService } from './sms-gateway.service';
import { SmsParserService } from './sms-parser.service';
import { WalletModule } from '../wallet/wallet.module';
import { ConfigModule } from '../config/config.module';

@Module({
  imports: [WalletModule, ConfigModule],
  controllers: [SmsGatewayController],
  providers: [SmsGatewayService, SmsParserService],
  exports: [SmsGatewayService, SmsParserService],
})
export class SmsGatewayModule {}
