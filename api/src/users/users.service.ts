import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private walletService: WalletService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        telegramId: true,
        username: true,
        firstName: true,
        lastName: true,
        photoUrl: true,
        balance: true,
        status: true,
        createdAt: true,
      },
    });

    return {
      ...user,
      telegramId: user.telegramId.toString(),
      balance: user.balance.toString(),
    };
  }

  async getBets(userId: string, page = 1, limit = 50) {
    const skip = (page - 1) * limit;

    const [bets, total] = await Promise.all([
      this.prisma.bet.findMany({
        where: { userId },
        include: { game: { select: { displayName: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.bet.count({ where: { userId } }),
    ]);

    return {
      bets: bets.map((b) => ({
        id: b.id,
        gameName: b.game.displayName,
        betAmount: b.amount.toString(),
        payout: (b.payout || 0).toString(),
        result: b.status === 'won' ? 'win' : b.status === 'lost' ? 'loss' : b.status,
        createdAt: b.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
