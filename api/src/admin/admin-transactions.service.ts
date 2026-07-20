import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuthService } from './admin-auth.service';
import { AuditLogService } from './audit-log.service';
import { DepositsWithdrawalsService } from '../deposits-withdrawals/deposits-withdrawals.service';

@Injectable()
export class AdminTransactionsService {
  constructor(
    private prisma: PrismaService,
    private adminAuth: AdminAuthService,
    private auditLog: AuditLogService,
    private depositsWithdrawals: DepositsWithdrawalsService,
  ) {}

  async getPending(params: {
    type?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const { type, status, page = 1, limit = 20 } = params;
    const skip = (page - 1) * limit;

    if (type === 'deposit') {
      const where: any = {};
      if (status) {
        where.status = status;
      } else {
        where.status = { in: ['pending_match', 'manual_review', 'unmatched', 'flagged_duplicate'] };
      }

      const [items, total] = await Promise.all([
        this.prisma.depositRequest.findMany({
          where,
          include: {
            user: { select: { id: true, username: true, firstName: true, telegramId: true } },
            matchedSms: true,
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        this.prisma.depositRequest.count({ where }),
      ]);

      return {
        items: items.map((i) => ({
          ...i,
          claimedAmount: i.claimedAmount.toString(),
          userParsedAmount: i.userParsedAmount?.toString() ?? null,
          bankParsedAmount: i.bankParsedAmount?.toString() ?? null,
          user: i.user ? { ...i.user, telegramId: i.user.telegramId?.toString() ?? null } : null,
        })),
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    }

    // withdrawal
    const validWithdrawalStatuses = ['pending', 'confirmed', 'failed', 'expired'];
    const where: any = { type: 'withdraw' };
    if (status) {
      where.status = validWithdrawalStatuses.includes(status) ? status : 'pending';
    } else {
      where.status = 'pending';
    }

    const [items, total] = await Promise.all([
      this.prisma.walletTransaction.findMany({
        where,
        include: {
          user: { select: { id: true, username: true, firstName: true, telegramId: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.walletTransaction.count({ where }),
    ]);

    return {
      items: items.map((i) => ({
        ...i,
        amount: i.amount.toString(),
        balanceAfter: i.balanceAfter.toString(),
        user: i.user ? { ...i.user, telegramId: i.user.telegramId?.toString() ?? null } : null,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getDetail(id: string) {
    // Try deposit request first
    const depositRequest = await this.prisma.depositRequest.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, username: true, firstName: true, telegramId: true, balance: true, status: true },
        },
        matchedSms: true,
      },
    });

    if (depositRequest) {
      return {
        type: 'deposit',
        depositRequest: {
          ...depositRequest,
          claimedAmount: depositRequest.claimedAmount.toString(),
          userParsedAmount: depositRequest.userParsedAmount?.toString() ?? null,
          bankParsedAmount: depositRequest.bankParsedAmount?.toString() ?? null,
          user: depositRequest.user ? { ...depositRequest.user, telegramId: depositRequest.user.telegramId?.toString() ?? null, balance: depositRequest.user.balance.toString() } : null,
        },
      };
    }

    // Try wallet transaction (withdrawal)
    const walletTx = await this.prisma.walletTransaction.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, username: true, firstName: true, telegramId: true, balance: true, status: true },
        },
      },
    });

    if (walletTx) {
      return {
        type: 'withdrawal',
        walletTransaction: {
          ...walletTx,
          amount: walletTx.amount.toString(),
          balanceAfter: walletTx.balanceAfter.toString(),
          user: walletTx.user ? { ...walletTx.user, telegramId: walletTx.user.telegramId?.toString() ?? null, balance: walletTx.user.balance.toString() } : null,
        },
      };
    }

    throw new NotFoundException('Transaction not found');
  }

  async approve(id: string, adminId: string, pin: string) {
    await this.adminAuth.verifyPin(adminId, pin);

    const depositRequest = await this.prisma.depositRequest.findUnique({ where: { id } });
    if (depositRequest) {
      const result = await this.depositsWithdrawals.approveDepositRequest(id);
      await this.auditLog.log({
        adminId,
        action: 'deposit_approve',
        targetId: id,
        metadata: { depositRequestId: id, userId: depositRequest.userId },
      });
      return result;
    }

    const walletTx = await this.prisma.walletTransaction.findUnique({ where: { id } });
    if (walletTx && walletTx.type === 'withdraw') {
      const result = await this.depositsWithdrawals.approveWithdrawal(walletTx.referenceId);
      await this.auditLog.log({
        adminId,
        action: 'withdrawal_approve',
        targetId: id,
        metadata: { referenceId: walletTx.referenceId, userId: walletTx.userId },
      });
      return result;
    }

    throw new NotFoundException('Transaction not found');
  }

  async reject(id: string, adminId: string, pin: string, reason: string) {
    await this.adminAuth.verifyPin(adminId, pin);

    const depositRequest = await this.prisma.depositRequest.findUnique({ where: { id } });
    if (depositRequest) {
      const result = await this.depositsWithdrawals.rejectDepositRequest(id, reason);
      await this.auditLog.log({
        adminId,
        action: 'deposit_reject',
        targetId: id,
        reason,
        metadata: { depositRequestId: id, userId: depositRequest.userId },
      });
      return result;
    }

    const walletTx = await this.prisma.walletTransaction.findUnique({ where: { id } });
    if (walletTx && walletTx.type === 'withdraw') {
      const result = await this.depositsWithdrawals.rejectWithdrawal(walletTx.referenceId, reason);
      await this.auditLog.log({
        adminId,
        action: 'withdrawal_reject',
        targetId: id,
        reason,
        metadata: { referenceId: walletTx.referenceId, userId: walletTx.userId },
      });
      return result;
    }

    throw new NotFoundException('Transaction not found');
  }
}
