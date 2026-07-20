import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuthService } from './admin-auth.service';
import { AuditLogService } from './audit-log.service';
import { WalletService } from '../wallet/wallet.service';
import { Decimal } from '@prisma/client/runtime/library';
import { randomUUID } from 'crypto';

@Injectable()
export class AdminLedgerService {
  constructor(
    private prisma: PrismaService,
    private adminAuth: AdminAuthService,
    private auditLog: AuditLogService,
    private walletService: WalletService,
  ) {}

  async list(params: {
    userId?: string;
    type?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  }) {
    const { userId, type, dateFrom, dateTo, page = 1, limit = 50 } = params;
    const skip = (page - 1) * limit;

    const validTypes = ['deposit', 'withdraw', 'bet', 'win', 'refund', 'adjustment'];
    const normalizedType = type === 'withdrawal' ? 'withdraw' : type;
    const where: any = {};
    if (userId) where.userId = userId;
    if (normalizedType && validTypes.includes(normalizedType)) where.type = normalizedType;
    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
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
        user: {
          ...i.user,
          telegramId: i.user.telegramId.toString(),
        },
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async adjust(params: {
    userId: string;
    amount: number;
    reason: string;
    adminId: string;
    pin: string;
  }) {
    const { userId, amount, reason, adminId, pin } = params;
    await this.adminAuth.verifyPin(adminId, pin);

    const decimalAmount = new Decimal(amount);
    const referenceId = `adj_${randomUUID()}`;

    if (decimalAmount.isZero()) {
      throw new BadRequestException('Amount cannot be zero');
    }

    let result;
    if (decimalAmount.gt(0)) {
      result = await this.walletService.credit(
        userId,
        decimalAmount,
        `admin_adjustment: ${reason}`,
        referenceId,
      );
    } else {
      result = await this.walletService.debit(
        userId,
        decimalAmount.abs(),
        `admin_adjustment: ${reason}`,
        referenceId,
      );
    }

    await this.auditLog.log({
      adminId,
      action: 'ledger_adjust',
      targetId: userId,
      reason,
      metadata: {
        amount: decimalAmount.toString(),
        referenceId,
        newBalance: result.newBalance.toString(),
      },
    });

    return {
      success: true,
      referenceId,
      newBalance: result.newBalance.toString(),
    };
  }

  async reconciliation() {
    const [balanceSum, deposits, withdrawals, adjustments] = await Promise.all([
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
        where: { type: 'adjustment', status: 'confirmed' },
        _sum: { amount: true },
      }),
    ]);

    const totalBalance = new Decimal(balanceSum._sum.balance?.toString() || '0');
    const totalDeposits = new Decimal(deposits._sum.amount?.toString() || '0');
    const totalWithdrawals = new Decimal(withdrawals._sum.amount?.toString() || '0').abs();
    const totalAdjustments = new Decimal(adjustments._sum.amount?.toString() || '0');

    const expectedBalance = totalDeposits.minus(totalWithdrawals).plus(totalAdjustments);
    const discrepancy = totalBalance.minus(expectedBalance);

    return {
      totalBalance: totalBalance.toString(),
      totalDeposits: totalDeposits.toString(),
      totalWithdrawals: totalWithdrawals.toString(),
      totalAdjustments: totalAdjustments.toString(),
      expectedBalance: expectedBalance.toString(),
      discrepancy: discrepancy.toString(),
      isBalanced: discrepancy.isZero(),
    };
  }
}
