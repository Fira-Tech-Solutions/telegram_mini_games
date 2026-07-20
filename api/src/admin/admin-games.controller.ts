import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminGamesService } from './admin-games.service';

@Controller('admin/games')
@UseGuards(AdminAuthGuard)
export class AdminGamesController {
  constructor(private gamesService: AdminGamesService) {}

  @Get()
  async list() {
    return this.gamesService.list();
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() body: { status?: string; displayName?: string; sortOrder?: number; iconUrl?: string },
    @Req() req: any,
  ) {
    return this.gamesService.update(id, body, req.user.id);
  }
}
