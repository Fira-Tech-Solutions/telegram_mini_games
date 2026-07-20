import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminLedgerService } from './admin-ledger.service';

@Controller('admin/ledger')
@UseGuards(AdminAuthGuard)
export class AdminLedgerController {
  constructor(private ledgerService: AdminLedgerService) {}

  @Get()
  async list(
    @Query('userId') userId?: string,
    @Query('type') type?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ledgerService.list({
      userId,
      type,
      dateFrom,
      dateTo,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Post('adjust')
  async adjust(
    @Body('userId') userId: string,
    @Body('amount') amount: number,
    @Body('reason') reason: string,
    @Body('pin') pin: string,
    @Req() req: any,
  ) {
    return this.ledgerService.adjust({
      userId,
      amount,
      reason,
      adminId: req.user.id,
      pin,
    });
  }

  @Get('reconciliation')
  async reconciliation() {
    return this.ledgerService.reconciliation();
  }
}
