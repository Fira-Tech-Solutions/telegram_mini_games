import { Controller, Post, Body, Get, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminAuthService } from './admin-auth.service';

@ApiTags('admin-auth')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private adminAuthService: AdminAuthService) {}

  @Post('verify-pin')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify admin PIN for destructive actions' })
  async verifyPin(@Request() req: any, @Body('pin') pin: string) {
    const valid = await this.adminAuthService.verifyPin(req.user.id, pin);
    return { valid };
  }

  @Post('set-pin')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Set or change admin PIN' })
  async setPin(@Request() req: any, @Body('pin') pin: string) {
    return this.adminAuthService.setPin(req.user.id, pin);
  }

  @Get('has-pin')
  @UseGuards(AdminAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Check if admin has PIN set' })
  async hasPin(@Request() req: any) {
    const hasPin = await this.adminAuthService.hasPin(req.user.id);
    return { hasPin };
  }
}
