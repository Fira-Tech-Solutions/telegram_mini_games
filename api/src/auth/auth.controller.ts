import { Controller, Post, Get, Body, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiOkResponse, ApiUnauthorizedResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { TelegramAuthDto } from './dto/telegram-auth.dto';
import { AdminLoginDto } from './dto/admin-login.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('telegram')
  @ApiOperation({ summary: 'Authenticate via Telegram initData' })
  @ApiOkResponse({ description: 'JWT token and user profile' })
  @ApiUnauthorizedResponse({ description: 'Invalid initData' })
  async telegramAuth(@Body() dto: TelegramAuthDto) {
    return this.authService.validateTelegramInitData(dto.initData);
  }

  @Post('admin')
  @ApiOperation({ summary: 'Admin login' })
  @ApiOkResponse({ description: 'Admin JWT token' })
  @ApiUnauthorizedResponse({ description: 'Invalid credentials' })
  async adminLogin(@Body() dto: AdminLoginDto) {
    return this.authService.adminLogin(dto.username, dto.password);
  }

  @Get('check-admin')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Check if current JWT is admin' })
  async checkAdmin(@Request() req: any) {
    return { isAdmin: req.user?.type === 'admin' };
  }
}
