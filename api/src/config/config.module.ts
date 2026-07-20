import { Module } from '@nestjs/common';
import { PlatformConfigService } from './config.service';
import { PlatformConfigController } from './config.controller';

@Module({
  providers: [PlatformConfigService],
  controllers: [PlatformConfigController],
  exports: [PlatformConfigService],
})
export class ConfigModule {}
