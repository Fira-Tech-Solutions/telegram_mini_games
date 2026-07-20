import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from './audit-log.service';

@Injectable()
export class AdminGamesService {
  constructor(
    private prisma: PrismaService,
    private auditLog: AuditLogService,
  ) {}

  async list() {
    const games = await this.prisma.game.findMany({
      include: {
        _count: { select: { bets: true } },
      },
      orderBy: { sortOrder: 'asc' },
    });

    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const stats = await Promise.all(
      games.map(async (game) => {
        const [bets24h, bets7d] = await Promise.all([
          this.prisma.bet.aggregate({
            where: { gameId: game.id, createdAt: { gte: oneDayAgo } },
            _count: true,
            _sum: { amount: true },
          }),
          this.prisma.bet.aggregate({
            where: { gameId: game.id, createdAt: { gte: sevenDaysAgo } },
            _count: true,
            _sum: { amount: true },
          }),
        ]);

        const wins24h = await this.prisma.bet.aggregate({
          where: { gameId: game.id, status: 'won', createdAt: { gte: oneDayAgo } },
          _count: true,
          _sum: { payout: true },
        });

        const wins7d = await this.prisma.bet.aggregate({
          where: { gameId: game.id, status: 'won', createdAt: { gte: sevenDaysAgo } },
          _count: true,
          _sum: { payout: true },
        });

        return {
          id: game.id,
          slug: game.slug,
          displayName: game.displayName,
          description: game.description,
          status: game.status,
          type: game.type,
          iconUrl: game.iconUrl,
          sortOrder: game.sortOrder,
          totalBets: game._count.bets,
          stats24h: {
            betCount: bets24h._count,
            betAmount: (bets24h._sum.amount || 0).toString(),
            winCount: wins24h._count,
            winAmount: (wins24h._sum.payout || 0).toString(),
          },
          stats7d: {
            betCount: bets7d._count,
            betAmount: (bets7d._sum.amount || 0).toString(),
            winCount: wins7d._count,
            winAmount: (wins7d._sum.payout || 0).toString(),
          },
          createdAt: game.createdAt,
          updatedAt: game.updatedAt,
        };
      }),
    );

    return stats;
  }

  async update(
    id: string,
    data: { status?: string; displayName?: string; sortOrder?: number; iconUrl?: string },
    adminId: string,
  ) {
    const game = await this.prisma.game.findUnique({ where: { id } });
    if (!game) throw new Error('Game not found');

    const before = {
      status: game.status,
      displayName: game.displayName,
      sortOrder: game.sortOrder,
      iconUrl: game.iconUrl,
    };

    const updateData: any = {};
    if (data.status !== undefined) updateData.status = data.status;
    if (data.displayName !== undefined) updateData.displayName = data.displayName;
    if (data.sortOrder !== undefined) updateData.sortOrder = data.sortOrder;
    if (data.iconUrl !== undefined) updateData.iconUrl = data.iconUrl;

    const updated = await this.prisma.game.update({
      where: { id },
      data: updateData,
    });

    await this.auditLog.log({
      adminId,
      action: 'game_update',
      targetId: id,
      metadata: { before, after: updateData },
    });

    return updated;
  }
}
