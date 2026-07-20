import { Controller, Post, Body, UseGuards, Request, HttpCode, HttpStatus, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { IsNumber, Min, Max, IsIn } from 'class-validator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CoinFlipService } from './coin-flip.service';
import { Decimal } from '@prisma/client/runtime/library';

class PlaceBetDto {
  @IsNumber()
  @Min(10)
  @Max(10000)
  amount: number;

  @IsIn(['heads', 'tails'])
  choice: 'heads' | 'tails';
}

@ApiTags('games')
@Controller('games/coin-flip')
export class CoinFlipController {
  constructor(private coinFlipService: CoinFlipService) {}

  @Post('bet')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Play coin flip — place bet and resolve immediately' })
  async placeBet(@Request() req: any, @Body() body: PlaceBetDto) {
    if (req.user.type !== 'user') {
      throw new BadRequestException('Only users can play games');
    }

    const result = await this.coinFlipService.play(
      req.user.id,
      new Decimal(body.amount),
      body.choice,
    );

    return result;
  }
}
