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
import { AdminTransactionsService } from './admin-transactions.service';

@Controller('admin/transactions')
@UseGuards(AdminAuthGuard)
export class AdminTransactionsController {
  constructor(private transactionsService: AdminTransactionsService) {}

  @Get('pending')
  async getPending(
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.transactionsService.getPending({
      type,
      status,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    });
  }

  @Get(':id')
  async getDetail(@Param('id') id: string) {
    return this.transactionsService.getDetail(id);
  }

  @Post(':id/approve')
  async approve(
    @Param('id') id: string,
    @Body('pin') pin: string,
    @Req() req: any,
  ) {
    return this.transactionsService.approve(id, req.user.id, pin);
  }

  @Post(':id/reject')
  async reject(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @Body('pin') pin: string,
    @Req() req: any,
  ) {
    return this.transactionsService.reject(id, req.user.id, pin, reason);
  }
}
