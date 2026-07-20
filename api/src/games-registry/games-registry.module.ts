import { Module } from '@nestjs/common';
import { GamesRegistryService } from './games-registry.service';
import { GamesRegistryController } from './games-registry.controller';

@Module({
  providers: [GamesRegistryService],
  controllers: [GamesRegistryController],
  exports: [GamesRegistryService],
})
export class GamesRegistryModule {}
