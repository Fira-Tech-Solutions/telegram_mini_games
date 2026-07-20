import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminUsersService } from './admin-users.service';

@Controller('admin/users')
@UseGuards(AdminAuthGuard)
export class AdminUsersController {
  constructor(private usersService: AdminUsersService) {}

  @Get()
  async list(
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.usersService.list({
      search,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    });
  }

  @Get(':id')
  async getDetail(@Param('id') id: string) {
    return this.usersService.getDetail(id);
  }

  @Post(':id/freeze')
  async freeze(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @Body('pin') pin: string,
    @Req() req: any,
  ) {
    return this.usersService.freeze(id, req.user.id, pin, reason);
  }

  @Post(':id/unfreeze')
  async unfreeze(
    @Param('id') id: string,
    @Body('pin') pin: string,
    @Req() req: any,
  ) {
    return this.usersService.unfreeze(id, req.user.id, pin);
  }

  @Post(':id/ban')
  async ban(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @Body('pin') pin: string,
    @Req() req: any,
  ) {
    return this.usersService.ban(id, req.user.id, pin, reason);
  }
}
