import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminOverviewService } from './admin-overview.service';

@Controller('admin')
@UseGuards(AdminAuthGuard)
export class AdminOverviewController {
  constructor(private overviewService: AdminOverviewService) {}

  @Get('overview')
  async getOverview() {
    return this.overviewService.getOverview();
  }
}
