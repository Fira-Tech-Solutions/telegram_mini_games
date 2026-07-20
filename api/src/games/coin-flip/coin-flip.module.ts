import { Module } from '@nestjs/common';
import { WalletModule } from '../../wallet/wallet.module';
import { GamesRegistryModule } from '../../games-registry/games-registry.module';
import { CoinFlipService } from './coin-flip.service';
import { CoinFlipController } from './coin-flip.controller';

@Module({
  imports: [WalletModule, GamesRegistryModule],
  providers: [CoinFlipService],
  controllers: [CoinFlipController],
})
export class CoinFlipModule {}
