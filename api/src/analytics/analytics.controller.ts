import { Controller, Get, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AnalyticsService } from './analytics.service';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  @Get('comprehensive')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get comprehensive platform analytics' })
  async getComprehensiveAnalytics(@Request() req: any) {
    // Check if user is admin - accept both type: 'admin' and regular users with admin flag
    const isAdmin = req.user?.type === 'admin' || req.user?.isAdmin === true;
    if (!isAdmin) {
      throw new Error('Unauthorized: Admin access required');
    }
    return this.analyticsService.getComprehensiveAnalytics();
  }
}
