import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  Headers,
  ForbiddenException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DepositsWithdrawalsService } from './deposits-withdrawals.service';
import { RequestDepositDto } from './dto/request-deposit.dto';
import { RequestWithdrawalDto } from './dto/request-withdrawal.dto';
import { InitiateDepositDto } from './dto/initiate-deposit.dto';
import { ConfirmDepositDto } from './dto/confirm-deposit.dto';

@ApiTags('deposits-withdrawals')
@ApiBearerAuth()
@Controller()
export class DepositsWithdrawalsController {
  constructor(
    private dwService: DepositsWithdrawalsService,
  ) {}

  // SMS-based deposit flow (new)
  @Post('deposits/initiate')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Initiate deposit — creates deposit request' })
  async initiateDeposit(
    @Request() req: { user: { id: string } },
    @Body() dto: InitiateDepositDto,
  ) {
    return this.dwService.initiateDeposit(
      req.user.id,
      dto.amount,
      dto.paymentMethod,
    );
  }

  @Post('deposits/parse-sms')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Parse SMS text and return extracted fields (preview)' })
  async parseSmsPreview(
    @Body() body: { smsText: string },
  ) {
    return this.dwService.parseSmsPreview(body.smsText);
  }

  @Get('deposits/:id/status')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get deposit status for polling' })
  async getDepositStatus(
    @Request() req: { user: { id: string } },
    @Param('id') depositRequestId: string,
  ) {
    return this.dwService.getDepositStatus(depositRequestId, req.user.id);
  }

  @Post('deposits/:id/confirm')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Confirm deposit payment (SMS or screenshot)' })
  async confirmDeposit(
    @Request() req: { user: { id: string } },
    @Param('id') depositRequestId: string,
    @Body() dto: ConfirmDepositDto,
  ) {
    return this.dwService.confirmDeposit(
      req.user.id,
      depositRequestId,
      dto.proofType,
      dto.proofContent,
      dto.proofFileUrl,
    );
  }

  // Legacy deposit flow (manual approval)
  @Post('deposits/request')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Request a deposit (legacy manual approval)' })
  async requestDeposit(
    @Request() req: { user: { id: string } },
    @Body() dto: RequestDepositDto,
  ) {
    return this.dwService.requestDeposit(
      req.user.id,
      dto.amount,
      dto.paymentMethod,
      dto.paymentRef,
      dto.proofType,
      dto.proofContent,
      dto.proofFileUrl,
    );
  }

  @Post('withdrawals/request')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Request a withdrawal' })
  async requestWithdrawal(
    @Request() req: { user: { id: string } },
    @Body() dto: RequestWithdrawalDto,
  ) {
    return this.dwService.requestWithdrawal(
      req.user.id,
      dto.amount,
      dto.paymentMethod,
      dto.accountName,
      dto.accountNumber,
    );
  }

  private assertInternalSecret(secret: string) {
    const expected = process.env.CHANNEL_BOT_SECRET || 'channel-bot-internal-secret';
    if (secret !== expected) {
      throw new ForbiddenException('Invalid internal secret');
    }
  }

  // Internal endpoints called by bot via shared secret (no JWT)
  @Post('admin/deposit-requests/:id/channel-approve')
  @ApiOperation({ summary: 'Channel bot approve deposit request' })
  async channelApproveDepositRequest(
    @Param('id') id: string,
    @Headers('x-internal-secret') secret: string,
  ) {
    this.assertInternalSecret(secret);
    return this.dwService.approveDepositRequest(id);
  }

  @Post('admin/deposit-requests/:id/channel-reject')
  @ApiOperation({ summary: 'Channel bot reject deposit request' })
  async channelRejectDepositRequest(
    @Param('id') id: string,
    @Headers('x-internal-secret') secret: string,
  ) {
    this.assertInternalSecret(secret);
    return this.dwService.rejectDepositRequest(id, 'Rejected via Telegram admin group');
  }

  @Post('admin/withdrawals/:id/channel-approve')
  @ApiOperation({ summary: 'Channel bot mark withdrawal as succeeded' })
  async channelApproveWithdrawal(
    @Param('id') id: string,
    @Headers('x-internal-secret') secret: string,
  ) {
    this.assertInternalSecret(secret);
    return this.dwService.approveWithdrawalById(id);
  }

  @Post('admin/withdrawals/:id/channel-reject')
  @ApiOperation({ summary: 'Channel bot reject withdrawal request' })
  async channelRejectWithdrawal(
    @Param('id') id: string,
    @Headers('x-internal-secret') secret: string,
  ) {
    this.assertInternalSecret(secret);
    return this.dwService.rejectWithdrawalById(id, 'Rejected via Telegram admin group');
  }
}
