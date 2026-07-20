import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PlatformConfigService } from './config.service';

@ApiTags('config')
@Controller('config')
export class PlatformConfigController {
  constructor(private configService: PlatformConfigService) {}

  @Get('limits')
  @ApiOperation({ summary: 'Get platform deposit/withdraw limits' })
  async getLimits() {
    return this.configService.getConfigLimits();
  }
}
