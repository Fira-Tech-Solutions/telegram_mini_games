import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Decimal } from '@prisma/client/runtime/library';

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get comprehensive platform analytics with deep descriptive metrics
   */
  async getComprehensiveAnalytics() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      userMetrics,
      depositMetrics,
      withdrawalMetrics,
      gameMetrics,
      smsMetrics,
      transactionMetrics,
      financialHealth,
      timeBasedMetrics,
    ] = await Promise.all([
      this.getUserMetrics(today, weekAgo, monthAgo),
      this.getDepositMetrics(today, weekAgo, monthAgo),
      this.getWithdrawalMetrics(today, weekAgo, monthAgo),
      this.getGameMetrics(today, weekAgo, monthAgo),
      this.getSmsMetrics(today, weekAgo),
      this.getTransactionMetrics(today, weekAgo, monthAgo),
      this.getFinancialHealth(),
      this.getTimeBasedMetrics(today, yesterday, weekAgo),
    ]);

    return {
      summary: this.generateSummary(userMetrics, depositMetrics, withdrawalMetrics, gameMetrics, financialHealth),
      users: userMetrics,
      deposits: depositMetrics,
      withdrawals: withdrawalMetrics,
      games: gameMetrics,
      smsGateway: smsMetrics,
      transactions: transactionMetrics,
      financialHealth,
      trends: timeBasedMetrics,
      generatedAt: now.toISOString(),
    };
  }

  /**
   * User engagement and growth metrics
   */
  private async getUserMetrics(today: Date, weekAgo: Date, monthAgo: Date) {
    const [
      totalUsers,
      activeUsers,
      newUsersToday,
      newUsersWeek,
      newUsersMonth,
      bannedUsers,
      userBalances,
      userActivity,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: 'active' } }),
      this.prisma.user.count({ where: { createdAt: { gte: today } } }),
      this.prisma.user.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.user.count({ where: { createdAt: { gte: monthAgo } } }),
      this.prisma.user.count({ where: { status: 'banned' } }),
      this.prisma.user.aggregate({
        _sum: { balance: true },
        _avg: { balance: true },
      }),
      this.getUserActivityStats(weekAgo),
    ]);

    const avgBalance = new Decimal(userBalances._avg.balance?.toString() || '0');
    const totalBalance = new Decimal(userBalances._sum.balance?.toString() || '0');

    return {
      total: totalUsers,
      active: activeUsers,
      banned: bannedUsers,
      growth: {
        today: newUsersToday,
        thisWeek: newUsersWeek,
        thisMonth: newUsersMonth,
        growthRateWeek: totalUsers > 0 ? ((newUsersWeek / totalUsers) * 100).toFixed(2) : '0',
      },
      balances: {
        total: totalBalance.toString(),
        average: avgBalance.toString(),
        distribution: await this.getBalanceDistribution(),
      },
      engagement: userActivity,
    };
  }

  /**
   * Deposit metrics with detailed breakdowns
   */
  private async getDepositMetrics(today: Date, weekAgo: Date, monthAgo: Date) {
    const [
      totalConfirmed,
      totalConfirmedAmount,
      pendingCount,
      pendingAmount,
      manualReviewCount,
      unmatchedCount,
      expiredCount,
      depositsToday,
      depositsWeek,
      depositsMonth,
      byPaymentMethod,
      byMatchConfidence,
      avgProcessingTime,
    ] = await Promise.all([
      this.prisma.depositRequest.count({ where: { status: 'confirmed' } }),
      this.prisma.depositRequest.aggregate({
        where: { status: 'confirmed' },
        _sum: { claimedAmount: true },
      }),
      this.prisma.depositRequest.count({
        where: { status: { in: ['pending_match', 'manual_review'] } },
      }),
      this.prisma.depositRequest.aggregate({
        where: { status: { in: ['pending_match', 'manual_review'] } },
        _sum: { claimedAmount: true },
      }),
      this.prisma.depositRequest.count({ where: { status: 'manual_review' } }),
      this.prisma.depositRequest.count({ where: { status: 'unmatched' } }),
      this.prisma.depositRequest.count({ where: { status: 'expired' } }),
      this.prisma.depositRequest.count({ where: { createdAt: { gte: today }, status: 'confirmed' } }),
      this.prisma.depositRequest.count({ where: { createdAt: { gte: weekAgo }, status: 'confirmed' } }),
      this.prisma.depositRequest.count({ where: { createdAt: { gte: monthAgo }, status: 'confirmed' } }),
      this.getDepositsByPaymentMethod(),
      this.getDepositsByMatchConfidence(),
      this.getAvgDepositProcessingTime(),
    ]);

    const totalAmount = new Decimal(totalConfirmedAmount._sum.claimedAmount?.toString() || '0');
    const pendingTotal = new Decimal(pendingAmount._sum.claimedAmount?.toString() || '0');

    return {
      volume: {
        totalConfirmed,
        totalAmount: totalAmount.toString(),
        averageDeposit: totalConfirmed > 0 ? totalAmount.div(totalConfirmed).toString() : '0',
      },
      status: {
        pending: pendingCount,
        pendingAmount: pendingTotal.toString(),
        manualReview: manualReviewCount,
        unmatched: unmatchedCount,
        expired: expiredCount,
        confirmationRate: totalConfirmed > 0 
          ? ((totalConfirmed / (totalConfirmed + pendingCount + unmatchedCount + expiredCount)) * 100).toFixed(2)
          : '0',
      },
      trends: {
        today: depositsToday,
        thisWeek: depositsWeek,
        thisMonth: depositsMonth,
      },
      breakdown: {
        byPaymentMethod: byPaymentMethod,
        byMatchConfidence: byMatchConfidence,
      },
      performance: {
        avgProcessingTime: avgProcessingTime,
        autoApprovalRate: await this.getAutoApprovalRate(),
      },
    };
  }

  /**
   * Withdrawal metrics
   */
  private async getWithdrawalMetrics(today: Date, weekAgo: Date, monthAgo: Date) {
    const [
      totalConfirmed,
      totalConfirmedAmount,
      pendingCount,
      pendingAmount,
      failedCount,
      withdrawalsToday,
      withdrawalsWeek,
      withdrawalsMonth,
      avgProcessingTime,
    ] = await Promise.all([
      this.prisma.walletTransaction.count({
        where: { type: 'withdraw', status: 'confirmed' },
      }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'withdraw', status: 'confirmed' },
        _sum: { amount: true },
      }),
      this.prisma.walletTransaction.count({
        where: { type: 'withdraw', status: 'pending' },
      }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'withdraw', status: 'pending' },
        _sum: { amount: true },
      }),
      this.prisma.walletTransaction.count({
        where: { type: 'withdraw', status: 'failed' },
      }),
      this.prisma.walletTransaction.count({
        where: { type: 'withdraw', status: 'confirmed', createdAt: { gte: today } },
      }),
      this.prisma.walletTransaction.count({
        where: { type: 'withdraw', status: 'confirmed', createdAt: { gte: weekAgo } },
      }),
      this.prisma.walletTransaction.count({
        where: { type: 'withdraw', status: 'confirmed', createdAt: { gte: monthAgo } },
      }),
      this.getAvgWithdrawalProcessingTime(),
    ]);

    const totalAmount = new Decimal(totalConfirmedAmount._sum.amount?.toString() || '0').abs();
    const pendingTotal = new Decimal(pendingAmount._sum.amount?.toString() || '0').abs();

    return {
      volume: {
        totalConfirmed,
        totalAmount: totalAmount.toString(),
        averageWithdrawal: totalConfirmed > 0 ? totalAmount.div(totalConfirmed).toString() : '0',
      },
      status: {
        pending: pendingCount,
        pendingAmount: pendingTotal.toString(),
        failed: failedCount,
        approvalRate: totalConfirmed > 0 
          ? ((totalConfirmed / (totalConfirmed + pendingCount + failedCount)) * 100).toFixed(2)
          : '0',
      },
      trends: {
        today: withdrawalsToday,
        thisWeek: withdrawalsWeek,
        thisMonth: withdrawalsMonth,
      },
      performance: {
        avgProcessingTime,
      },
    };
  }

  /**
   * Game performance metrics
   */
  private async getGameMetrics(today: Date, weekAgo: Date, monthAgo: Date) {
    const [
      totalBets,
      totalBetAmount,
      totalWins,
      totalWonAmount,
      totalLosses,
      betsToday,
      betsWeek,
      betsMonth,
      byGame,
      winRateByGame,
    ] = await Promise.all([
      this.prisma.bet.aggregate({ 
        _sum: { amount: true }, 
        _count: true 
      }),
      this.prisma.bet.aggregate({
        where: { status: 'won' },
        _sum: { payout: true },
        _count: true,
      }),
      this.prisma.bet.count({ where: { status: 'won' } }),
      this.prisma.bet.aggregate({
        where: { status: 'won' },
        _sum: { payout: true },
      }),
      this.prisma.bet.count({ where: { status: 'lost' } }),
      this.prisma.bet.count({ where: { createdAt: { gte: today } } }),
      this.prisma.bet.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.bet.count({ where: { createdAt: { gte: monthAgo } } }),
      this.getBetsByGame(),
      this.getWinRateByGame(),
    ]);

    const totalBetSum = (totalBetAmount._sum as any).amount 
      ? new Decimal((totalBetAmount._sum as any).amount.toString()) 
      : new Decimal(0);
    const totalWonSum = totalWonAmount._sum.payout 
      ? new Decimal(totalWonAmount._sum.payout.toString()) 
      : new Decimal(0);
    const houseEdge = totalBetSum.minus(totalWonSum);
    const overallWinRate = totalBets._count > 0 
      ? ((totalWins / totalBets._count) * 100).toFixed(2)
      : '0';

    return {
      overall: {
        totalBets: totalBets._count,
        totalBetAmount: totalBetSum.toString(),
        totalWins,
        totalLosses,
        totalWonAmount: totalWonSum.toString(),
        houseEdge: houseEdge.toString(),
        houseEdgePercent: totalBetSum.gt(0) ? houseEdge.div(totalBetSum).times(100).toString() : '0',
        winRate: overallWinRate,
        avgBetSize: totalBets._count > 0 ? totalBetSum.div(totalBets._count).toString() : '0',
      },
      trends: {
        today: betsToday,
        thisWeek: betsWeek,
        thisMonth: betsMonth,
      },
      byGame,
      performance: {
        winRateByGame,
      },
    };
  }

  /**
   * SMS Gateway metrics
   */
  private async getSmsMetrics(today: Date, weekAgo: Date) {
    const [
      totalSms,
      parsedSms,
      unmatchedSms,
      smsToday,
      smsWeek,
      avgMatchScore,
      autoApprovedCount,
      manualReviewCount,
    ] = await Promise.all([
      this.prisma.rawSmsLog.count(),
      this.prisma.rawSmsLog.count({ where: { parsed: true } }),
      this.prisma.rawSmsLog.count({
        where: { 
          parsed: true,
          depositRequests: { none: {} },
        },
      }),
      this.prisma.rawSmsLog.count({ where: { receivedAt: { gte: today } } }),
      this.prisma.rawSmsLog.count({ where: { receivedAt: { gte: weekAgo } } }),
      this.getAvgMatchScore(),
      this.prisma.depositRequest.count({
        where: { matchConfidence: 'score_high' },
      }),
      this.prisma.depositRequest.count({
        where: { matchConfidence: { in: ['score_medium', 'score_low'] } },
      }),
    ]);

    const parseSuccessRate = totalSms > 0 
      ? ((parsedSms / totalSms) * 100).toFixed(2)
      : '0';
    const matchRate = parsedSms > 0 
      ? (((parsedSms - unmatchedSms) / parsedSms) * 100).toFixed(2)
      : '0';

    return {
      volume: {
        totalReceived: totalSms,
        successfullyParsed: parsedSms,
        unmatched: unmatchedSms,
        parseSuccessRate: parseSuccessRate,
        matchRate: matchRate,
      },
      trends: {
        today: smsToday,
        thisWeek: smsWeek,
      },
      performance: {
        avgMatchScore,
        autoApproved: autoApprovedCount,
        manualReview: manualReviewCount,
        autoApprovalRate: (autoApprovedCount + manualReviewCount) > 0
          ? ((autoApprovedCount / (autoApprovedCount + manualReviewCount)) * 100).toFixed(2)
          : '0',
      },
    };
  }

  /**
   * Transaction metrics
   */
  private async getTransactionMetrics(today: Date, weekAgo: Date, monthAgo: Date) {
    const [
      totalTransactions,
      transactionsToday,
      transactionsWeek,
      transactionsMonth,
      byType,
      byStatus,
      failedTransactions,
    ] = await Promise.all([
      this.prisma.walletTransaction.count(),
      this.prisma.walletTransaction.count({ where: { createdAt: { gte: today } } }),
      this.prisma.walletTransaction.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.walletTransaction.count({ where: { createdAt: { gte: monthAgo } } }),
      this.getTransactionsByType(),
      this.getTransactionsByStatus(),
      this.prisma.walletTransaction.count({ where: { status: 'failed' } }),
    ]);

    const failureRate = totalTransactions > 0 
      ? ((failedTransactions / totalTransactions) * 100).toFixed(2)
      : '0';

    return {
      volume: {
        total: totalTransactions,
        today: transactionsToday,
        thisWeek: transactionsWeek,
        thisMonth: transactionsMonth,
      },
      breakdown: {
        byType,
        byStatus,
      },
      reliability: {
        failed: failedTransactions,
        failureRate: failureRate,
      },
    };
  }

  /**
   * Financial health metrics
   */
  private async getFinancialHealth() {
    const [
      totalUserBalances,
      totalDeposits,
      totalWithdrawals,
      pendingDeposits,
      pendingWithdrawals,
      confirmedDeposits,
      confirmedWithdrawals,
    ] = await Promise.all([
      this.prisma.user.aggregate({ _sum: { balance: true } }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'deposit', status: 'confirmed' },
        _sum: { amount: true },
      }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'withdraw', status: 'confirmed' },
        _sum: { amount: true },
      }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'deposit', status: 'pending' },
        _sum: { amount: true },
      }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'withdraw', status: 'pending' },
        _sum: { amount: true },
      }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'deposit', status: 'confirmed' },
        _sum: { amount: true },
      }),
      this.prisma.walletTransaction.aggregate({
        where: { type: 'withdraw', status: 'confirmed' },
        _sum: { amount: true },
      }),
    ]);

    const userBalances = new Decimal(totalUserBalances._sum.balance?.toString() || '0');
    const deposits = new Decimal(totalDeposits._sum.amount?.toString() || '0');
    const withdrawals = new Decimal(totalWithdrawals._sum.amount?.toString() || '0').abs();
    const pendingDep = new Decimal(pendingDeposits._sum.amount?.toString() || '0');
    const pendingWith = new Decimal(pendingWithdrawals._sum.amount?.toString() || '0').abs();

    const netDeposits = deposits.minus(withdrawals);
    const liquidity = userBalances.minus(pendingWith);
    const pendingVolume = pendingDep.plus(pendingWith);

    return {
      liquidity: {
        totalUserBalances: userBalances.toString(),
        pendingWithdrawals: pendingWith.toString(),
        availableLiquidity: liquidity.toString(),
      },
      cashFlow: {
        totalDeposits: deposits.toString(),
        totalWithdrawals: withdrawals.toString(),
        netDeposits: netDeposits.toString(),
        pendingVolume: pendingVolume.toString(),
      },
    };
  }

  /**
   * Time-based trend metrics
   */
  private async getTimeBasedMetrics(today: Date, yesterday: Date, weekAgo: Date) {
    const [
      hourlyToday,
      dailyLast7Days,
      hourlyComparison,
    ] = await Promise.all([
      this.getHourlyData(today),
      this.getDailyData(weekAgo, today),
      this.getHourlyComparison(today, yesterday),
    ]);

    return {
      hourlyToday,
      dailyLast7Days,
      hourlyComparison,
    };
  }

  /**
   * Generate executive summary
   */
  private generateSummary(
    userMetrics: any,
    depositMetrics: any,
    withdrawalMetrics: any,
    gameMetrics: any,
    financialHealth: any,
  ) {
    return {
      headline: `Platform has ${userMetrics.active} active users with ${depositMetrics.volume.totalConfirmed} confirmed deposits totaling ${Number(depositMetrics.volume.totalAmount).toLocaleString()} ETB`,
      keyInsights: [
        `User growth: ${userMetrics.growth.thisWeek} new users this week (${userMetrics.growth.growthRateWeek}% growth rate)`,
        `Deposit performance: ${depositMetrics.performance.autoApprovalRate}% auto-approval rate with ${depositMetrics.status.pending} pending`,
        `Game revenue: House edge of ${Number(gameMetrics.overall.houseEdge).toLocaleString()} ETB (${gameMetrics.overall.houseEdgePercent}% of total bets)`,
        `Financial health: ${Number(financialHealth.liquidity.availableLiquidity).toLocaleString()} ETB available liquidity`,
      ],
      alerts: this.generateAlerts(userMetrics, depositMetrics, withdrawalMetrics, gameMetrics, financialHealth),
    };
  }

  /**
   * Generate actionable alerts
   */
  private generateAlerts(
    userMetrics: any,
    depositMetrics: any,
    withdrawalMetrics: any,
    gameMetrics: any,
    financialHealth: any,
  ) {
    const alerts = [];

    if (parseInt(depositMetrics.status.pending) > 10) {
      alerts.push({
        level: 'warning',
        message: `${depositMetrics.status.pending} deposits pending review - requires attention`,
      });
    }

    if (parseFloat(gameMetrics.overall.winRate) > 55) {
      alerts.push({
        level: 'warning',
        message: `High win rate of ${gameMetrics.overall.winRate}% - monitor game fairness`,
      });
    }

    if (parseFloat(financialHealth.liquidity.availableLiquidity) < 0) {
      alerts.push({
        level: 'critical',
        message: 'Negative liquidity - immediate action required',
      });
    }

    if (parseInt(userMetrics.banned) > 0) {
      alerts.push({
        level: 'info',
        message: `${userMetrics.banned} banned users - review ban policies`,
      });
    }

    return alerts;
  }

  // Helper methods for detailed breakdowns
  private async getBalanceDistribution() {
    const ranges = [
      { min: 0, max: 100, label: '0-100 ETB' },
      { min: 100, max: 500, label: '100-500 ETB' },
      { min: 500, max: 1000, label: '500-1K ETB' },
      { min: 1000, max: 5000, label: '1K-5K ETB' },
      { min: 5000, max: Infinity, label: '5K+ ETB' },
    ];

    const distribution = await Promise.all(
      ranges.map(async (range) => {
        const count = await this.prisma.user.count({
          where: {
            balance: {
              gte: range.min,
              lt: range.max === Infinity ? undefined : range.max,
            },
          },
        });
        return { label: range.label, count };
      }),
    );

    return distribution;
  }

  private async getUserActivityStats(since: Date) {
    const activeUsers = await this.prisma.user.count({
      where: {
        OR: [
          { transactions: { some: { createdAt: { gte: since } } } },
          { bets: { some: { createdAt: { gte: since } } } },
        ],
      },
    });

    return {
      activeLast7Days: activeUsers,
      activityRate: activeUsers,
    };
  }

  private async getDepositsByPaymentMethod() {
    const methods = await this.prisma.depositRequest.groupBy({
      by: ['paymentMethod'],
      _count: true,
      _sum: { claimedAmount: true },
      where: { status: 'confirmed' },
    });

    return methods.map((m) => ({
      method: m.paymentMethod,
      count: m._count,
      amount: m._sum.claimedAmount?.toString() || '0',
    }));
  }

  private async getDepositsByMatchConfidence() {
    const confidences = await this.prisma.depositRequest.groupBy({
      by: ['matchConfidence'],
      _count: true,
      where: { matchConfidence: { not: null } },
    });

    return confidences.map((c) => ({
      confidence: c.matchConfidence,
      count: c._count,
    }));
  }

  private async getAvgDepositProcessingTime() {
    const deposits = await this.prisma.depositRequest.findMany({
      where: {
        status: 'confirmed',
        matchedAt: { not: null },
      },
      select: {
        createdAt: true,
        matchedAt: true,
      },
      take: 100,
    });

    if (deposits.length === 0) return 'N/A';

    const totalMinutes = deposits.reduce((sum, d) => {
      const diff = d.matchedAt!.getTime() - d.createdAt.getTime();
      return sum + diff / 60000;
    }, 0);

    return `${(totalMinutes / deposits.length).toFixed(2)} minutes`;
  }

  private async getAutoApprovalRate() {
    const total = await this.prisma.depositRequest.count({
      where: { matchConfidence: { not: null } },
    });

    if (total === 0) return '0';

    const autoApproved = await this.prisma.depositRequest.count({
      where: { matchConfidence: 'score_high' },
    });

    return ((autoApproved / total) * 100).toFixed(2);
  }

  private async getAvgWithdrawalProcessingTime() {
    // Since WalletTransaction doesn't have updatedAt, we'll use a different approach
    // For withdrawals, we'll estimate based on when they were created vs confirmed
    // This is a limitation of the current schema - in production, you'd want to track approval time
    const withdrawals = await this.prisma.walletTransaction.findMany({
      where: {
        type: 'withdraw',
        status: 'confirmed',
      },
      select: {
        createdAt: true,
      },
      take: 100,
      orderBy: { createdAt: 'desc' },
    });

    if (withdrawals.length === 0) return 'N/A';

    // Since we don't have approval timestamp, we'll return a placeholder
    // In a real system, you'd add an approvedAt field to the schema
    return 'Tracking not available (requires approvedAt field)';
  }

  private async getBetsByGame() {
    const games = await this.prisma.bet.groupBy({
      by: ['gameId'],
      _count: true,
      _sum: { amount: true },
    });

    const results = await Promise.all(
      games.map(async (g) => {
        const game = await this.prisma.game.findUnique({
          where: { id: g.gameId },
          select: { displayName: true },
        });
        return {
          gameName: game?.displayName || 'Unknown',
          count: g._count,
          amount: g._sum.amount?.toString() || '0',
        };
      }),
    );

    return results;
  }

  private async getWinRateByGame() {
    const games = await this.prisma.game.findMany({
      select: { id: true, displayName: true },
    });

    const results = await Promise.all(
      games.map(async (game) => {
        const [total, wins, totalAmount, wonAmount] = await Promise.all([
          this.prisma.bet.count({ where: { gameId: game.id } }),
          this.prisma.bet.count({ where: { gameId: game.id, status: 'won' } }),
          this.prisma.bet.aggregate({
            where: { gameId: game.id },
            _sum: { amount: true },
          }),
          this.prisma.bet.aggregate({
            where: { gameId: game.id, status: 'won' },
            _sum: { payout: true },
          }),
        ]);

        return {
          gameName: game.displayName,
          winRate: total > 0 ? ((wins / total) * 100).toFixed(2) : '0',
          totalBets: total,
          totalBetAmount: totalAmount._sum.amount?.toString() || '0',
          totalWonAmount: wonAmount._sum.payout?.toString() || '0',
        };
      }),
    );

    return results;
  }

  private async getAvgMatchScore() {
    const deposits = await this.prisma.depositRequest.findMany({
      where: { matchScore: { not: null } },
      select: { matchScore: true },
      take: 100,
    });

    if (deposits.length === 0) return 'N/A';

    const total = deposits.reduce((sum, d) => sum + (d.matchScore || 0), 0);
    return (total / deposits.length).toFixed(2);
  }

  private async getTransactionsByType() {
    const types = await this.prisma.walletTransaction.groupBy({
      by: ['type'],
      _count: true,
    });

    return types.map((t) => ({
      type: t.type,
      count: t._count,
    }));
  }

  private async getTransactionsByStatus() {
    const statuses = await this.prisma.walletTransaction.groupBy({
      by: ['status'],
      _count: true,
    });

    return statuses.map((s) => ({
      status: s.status,
      count: s._count,
    }));
  }

  private async getHourlyData(date: Date) {
    const hourly = [];
    for (let i = 0; i < 24; i++) {
      const hourStart = new Date(date);
      hourStart.setHours(i, 0, 0, 0);
      const hourEnd = new Date(hourStart);
      hourEnd.setHours(i + 1, 0, 0, 0);

      const [deposits, bets] = await Promise.all([
        this.prisma.depositRequest.count({
          where: {
            createdAt: { gte: hourStart, lt: hourEnd },
            status: 'confirmed',
          },
        }),
        this.prisma.bet.count({
          where: {
            createdAt: { gte: hourStart, lt: hourEnd },
          },
        }),
      ]);

      hourly.push({
        hour: i,
        deposits,
        bets,
      });
    }

    return hourly;
  }

  private async getDailyData(since: Date, until: Date) {
    const daily = [];
    const current = new Date(since);

    while (current < until) {
      const dayStart = new Date(current);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);

      const [deposits, withdrawals, bets, newUsers] = await Promise.all([
        this.prisma.depositRequest.count({
          where: {
            createdAt: { gte: dayStart, lt: dayEnd },
            status: 'confirmed',
          },
        }),
        this.prisma.walletTransaction.count({
          where: {
            createdAt: { gte: dayStart, lt: dayEnd },
            type: 'withdraw',
            status: 'confirmed',
          },
        }),
        this.prisma.bet.count({
          where: {
            createdAt: { gte: dayStart, lt: dayEnd },
          },
        }),
        this.prisma.user.count({
          where: {
            createdAt: { gte: dayStart, lt: dayEnd },
          },
        }),
      ]);

      daily.push({
        date: dayStart.toISOString().split('T')[0],
        deposits,
        withdrawals,
        bets,
        newUsers,
      });

      current.setDate(current.getDate() + 1);
    }

    return daily;
  }

  private async getHourlyComparison(today: Date, yesterday: Date) {
    const comparison = [];

    for (let i = 0; i < 24; i++) {
      const todayHourStart = new Date(today);
      todayHourStart.setHours(i, 0, 0, 0);
      const todayHourEnd = new Date(todayHourStart);
      todayHourEnd.setHours(i + 1, 0, 0, 0);

      const yesterdayHourStart = new Date(yesterday);
      yesterdayHourStart.setHours(i, 0, 0, 0);
      const yesterdayHourEnd = new Date(yesterdayHourStart);
      yesterdayHourEnd.setHours(i + 1, 0, 0, 0);

      const [todayDeposits, yesterdayDeposits] = await Promise.all([
        this.prisma.depositRequest.count({
          where: {
            createdAt: { gte: todayHourStart, lt: todayHourEnd },
            status: 'confirmed',
          },
        }),
        this.prisma.depositRequest.count({
          where: {
            createdAt: { gte: yesterdayHourStart, lt: yesterdayHourEnd },
            status: 'confirmed',
          },
        }),
      ]);

      const change = yesterdayDeposits > 0 
        ? (((todayDeposits - yesterdayDeposits) / yesterdayDeposits) * 100).toFixed(2)
        : '0';

      comparison.push({
        hour: i,
        today: todayDeposits,
        yesterday: yesterdayDeposits,
        changePercent: change,
      });
    }

    return comparison;
  }
}
