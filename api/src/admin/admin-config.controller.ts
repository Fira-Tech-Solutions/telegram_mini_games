import {
  Controller,
  Get,
  Patch,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminConfigService } from './admin-config.service';

@Controller('admin/config')
@UseGuards(AdminAuthGuard)
export class AdminConfigController {
  constructor(private configService: AdminConfigService) {}

  @Get()
  async getAll() {
    return this.configService.getAll();
  }

  @Patch()
  async update(
    @Body() body: {
      minDeposit?: string;
      maxDeposit?: string;
      minWithdraw?: string;
      maxWithdraw?: string;
      dailyWithdrawLimit?: string;
      pin: string;
    },
    @Req() req: any,
  ) {
    return this.configService.update({
      ...body,
      adminId: req.user.id,
    });
  }
}
