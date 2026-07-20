import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { WalletService } from '../../wallet/wallet.service';
import { GamesRegistryService } from '../../games-registry/games-registry.service';
import { Decimal } from '@prisma/client/runtime/library';
import * as crypto from 'crypto';

const GAME_SLUG = 'coin-flip';
const MIN_BET = new Decimal(10);
const MAX_BET = new Decimal(10000);
const PAYOUT_MULTIPLIER = 1.95;

@Injectable()
export class CoinFlipService {
  constructor(
    private prisma: PrismaService,
    private wallet: WalletService,
    private gamesRegistry: GamesRegistryService,
  ) {}

  async play(userId: string, betAmount: Decimal, choice: 'heads' | 'tails') {
    if (betAmount.lt(MIN_BET) || betAmount.gt(MAX_BET)) {
      throw new BadRequestException(`Bet must be between ${MIN_BET} and ${MAX_BET}`);
    }

    if (!['heads', 'tails'].includes(choice)) {
      throw new BadRequestException('Choice must be "heads" or "tails"');
    }

    const game = await this.gamesRegistry.getGameBySlug(GAME_SLUG);

    const serverSeed = crypto.randomBytes(32).toString('hex');
    const serverSeedHash = crypto.createHash('sha256').update(serverSeed).digest('hex');

    const flipResult = crypto.randomBytes(1)[0] % 2 === 0 ? 'heads' : 'tails';
    const won = choice === flipResult;
    const payout = won ? betAmount.times(PAYOUT_MULTIPLIER) : new Decimal(0);

    const referenceId = `bet:${game.id}:${Date.now()}:${crypto.randomBytes(8).toString('hex')}`;

    // Debit bet amount
    const { newBalance: afterBet } = await this.wallet.debit(
      userId,
      betAmount,
      `bet:coin-flip:${choice}`,
      referenceId,
      game.id,
    );

    // Create bet record
    const bet = await this.prisma.bet.create({
      data: {
        userId,
        gameId: game.id,
        amount: betAmount,
        status: won ? 'won' : 'lost',
        result: {
          choice,
          serverSeed,
          serverSeedHash,
          flipResult,
          won,
        },
        payout: won ? payout : null,
        referenceId,
        resolvedAt: new Date(),
      },
    });

    // Credit winnings if won
    let finalBalance = afterBet;
    if (won) {
      const winRef = `win:${game.id}:${Date.now()}:${crypto.randomBytes(8).toString('hex')}`;
      const { newBalance } = await this.wallet.credit(
        userId,
        payout,
        'win:coin-flip',
        winRef,
        game.id,
      );
      finalBalance = newBalance;
    }

    return {
      betId: bet.id,
      choice,
      flipResult,
      won,
      payout: won ? payout.toString() : '0',
      betAmount: betAmount.toString(),
      balance: finalBalance.toString(),
      serverSeedHash,
      timestamp: bet.createdAt,
    };
  }
}
