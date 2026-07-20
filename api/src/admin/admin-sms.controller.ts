import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminSmsService } from './admin-sms.service';

@Controller('admin/sms')
@UseGuards(AdminAuthGuard)
export class AdminSmsController {
  constructor(private smsService: AdminSmsService) {}

  @Get('status')
  async getStatus() {
    return this.smsService.getStatus();
  }

  @Get('unparsed')
  async getUnparsed(@Query('limit') limit?: string) {
    return this.smsService.getUnparsed(limit ? parseInt(limit, 10) : 50);
  }

  @Get('log')
  async getLog(
    @Query('matched') matched?: string,
    @Query('limit') limit?: string,
  ) {
    return this.smsService.getLog({
      matched,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Post(':smsId/match/:depositId')
  async manualMatch(
    @Param('smsId') smsId: string,
    @Param('depositId') depositId: string,
    @Req() req: any,
  ) {
    return this.smsService.manualMatch(smsId, depositId, req.user.id);
  }
}
