import { Module } from '@nestjs/common';
import { DepositsWithdrawalsModule } from '../deposits-withdrawals/deposits-withdrawals.module';
import { BotController } from './bot.controller';
import { BotService } from './bot.service';

@Module({
  imports: [DepositsWithdrawalsModule],
  controllers: [BotController],
  providers: [BotService],
  exports: [BotService],
})
export class BotModule {}
