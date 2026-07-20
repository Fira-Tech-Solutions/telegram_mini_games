import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminOverviewService {
  constructor(private prisma: PrismaService) {}

  async getOverview() {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);

    const [
      totalBalanceResult,
      activeUsers24h,
      todayDeposits,
      todayWithdrawals,
      pendingDeposits,
      pendingWithdrawals,
      unparsedSms,
      lastSms,
    ] = await Promise.all([
      this.prisma.user.aggregate({ _sum: { balance: true } }),
      this.prisma.user.count({
        where: {
          OR: [
            {
              transactions: {
                some: { createdAt: { gte: oneDayAgo } },
              },
            },
            {
              bets: {
                some: { createdAt: { gte: oneDayAgo } },
              },
            },
          ],
        },
      }),
      this.prisma.walletTransaction.aggregate({
        where: {
          type: 'deposit',
          status: 'confirmed',
          createdAt: { gte: startOfDay },
        },
        _sum: { amount: true },
        _count: true,
      }),
      this.prisma.walletTransaction.aggregate({
        where: {
          type: 'withdraw',
          status: 'confirmed',
          createdAt: { gte: startOfDay },
        },
        _sum: { amount: true },
        _count: true,
      }),
      this.prisma.depositRequest.count({
        where: { status: { in: ['pending_match', 'manual_review'] } },
      }),
      this.prisma.walletTransaction.count({
        where: { type: 'withdraw', status: 'pending' },
      }),
      this.prisma.rawSmsLog.count({ where: { parsed: false } }),
      this.prisma.rawSmsLog.findFirst({
        orderBy: { receivedAt: 'desc' },
        select: { receivedAt: true },
      }),
    ]);

    return {
      totalBalance: (totalBalanceResult._sum.balance || 0).toString(),
      activeUsers24h,
      todayDeposits: {
        count: todayDeposits._count,
        totalAmount: (todayDeposits._sum.amount || 0).toString(),
      },
      todayWithdrawals: {
        count: todayWithdrawals._count,
        totalAmount: (todayWithdrawals._sum.amount || 0).toString(),
      },
      pendingReviewCounts: {
        deposits: pendingDeposits,
        withdrawals: pendingWithdrawals,
        unparsedSms,
      },
      smsGatewayStatus: {
        online: lastSms ? lastSms.receivedAt >= fiveMinAgo : false,
        lastPingAt: lastSms?.receivedAt?.toISOString() || null,
      },
    };
  }
}
