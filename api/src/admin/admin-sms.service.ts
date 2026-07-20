import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from './audit-log.service';
import { DepositsWithdrawalsService } from '../deposits-withdrawals/deposits-withdrawals.service';

@Injectable()
export class AdminSmsService {
  constructor(
    private prisma: PrismaService,
    private auditLog: AuditLogService,
    private depositsWithdrawals: DepositsWithdrawalsService,
  ) {}

  async getStatus() {
    const now = new Date();
    const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [lastSms, unparsedCount, total24h, matched24h] = await Promise.all([
      this.prisma.rawSmsLog.findFirst({
        orderBy: { receivedAt: 'desc' },
        select: { receivedAt: true },
      }),
      this.prisma.rawSmsLog.count({ where: { parsed: false } }),
      this.prisma.rawSmsLog.count({
        where: { receivedAt: { gte: oneDayAgo } },
      }),
      this.prisma.rawSmsLog.count({
        where: { receivedAt: { gte: oneDayAgo }, parsed: true },
      }),
    ]);

    return {
      online: lastSms ? lastSms.receivedAt >= fiveMinAgo : false,
      lastPingAt: lastSms?.receivedAt?.toISOString() || null,
      unparsedCount,
      totals24h: {
        total: total24h,
        matched: matched24h,
        unmatched: total24h - matched24h,
      },
    };
  }

  async getUnparsed(limit = 50) {
    const logs = await this.prisma.rawSmsLog.findMany({
      where: { parsed: false },
      orderBy: { receivedAt: 'desc' },
      take: limit,
    });

    return logs.map((log) => ({
      ...log,
      parsedAmount: log.parsedAmount?.toString() ?? null,
    }));
  }

  async getLog(params: { matched?: string; limit?: number }) {
    const { matched, limit = 50 } = params;

    const where: any = {};
    if (matched === 'true') where.parsed = true;
    if (matched === 'false') where.parsed = false;

    const logs = await this.prisma.rawSmsLog.findMany({
      where,
      orderBy: { receivedAt: 'desc' },
      take: limit,
      include: {
        depositRequests: {
          select: { id: true, status: true, claimedAmount: true },
        },
      },
    });

    return logs.map((log) => ({
      ...log,
      parsedAmount: log.parsedAmount?.toString() ?? null,
      depositRequests: log.depositRequests.map((d) => ({
        ...d,
        claimedAmount: d.claimedAmount.toString(),
      })),
    }));
  }

  async manualMatch(smsId: string, depositId: string, adminId: string) {
    const result = await this.depositsWithdrawals.manualMatchSmsToDeposit(smsId, depositId);

    await this.auditLog.log({
      adminId,
      action: 'sms_manual_match',
      targetId: smsId,
      metadata: {
        smsLogId: smsId,
        depositRequestId: depositId,
        amount: result.amount,
      },
    });

    return result;
  }
}
