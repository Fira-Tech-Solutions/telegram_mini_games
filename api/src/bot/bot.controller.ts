import {
  Body,
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import type { Request, Response } from 'express';
import { BotService } from './bot.service';

class SetWebhookDto {
  @IsOptional()
  @IsString()
  url?: string;
}

@Controller('bot')
export class BotController {
  constructor(private readonly botService: BotService) {}

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(@Req() req: Request, @Res() res: Response) {
    return this.botService.handleWebhook(req, res);
  }

  @Post('set-webhook')
  @HttpCode(HttpStatus.OK)
  async setWebhook(
    @Headers('x-internal-secret') secret: string,
    @Body() body: SetWebhookDto,
  ) {
    const expected = process.env.CHANNEL_BOT_SECRET || 'channel-bot-internal-secret';
    if (secret !== expected) {
      throw new ForbiddenException('Invalid internal secret');
    }
    return this.botService.registerWebhook(body?.url);
  }
}
