import {
  Injectable,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Decimal } from '@prisma/client/runtime/library';
import { TransactionType } from '@prisma/client';

@Injectable()
export class WalletService {
  constructor(private prisma: PrismaService) {}

  /**
   * Credit funds to a user's balance.
   * This is an internal service-to-service method — game modules call this.
   * Uses SELECT ... FOR UPDATE to prevent race conditions.
   * Idempotent via reference_id unique constraint.
   */
  async credit(
    userId: string,
    amount: Decimal,
    reason: string,
    referenceId: string,
    gameId?: string,
  ) {
    if (amount.lte(0)) {
      throw new BadRequestException('Credit amount must be positive');
    }

    return this.prisma.$transaction(async (tx) => {
      // Lock the user row
      const users = await tx.$queryRaw<{ id: string; balance: string }[]>`
        SELECT id, balance::text FROM users WHERE id = ${userId} FOR UPDATE
      `;
      const user = users[0];

      if (!user) {
        throw new BadRequestException('User not found');
      }

      const newBalance = new Decimal(user.balance).plus(amount);

      // Update cached balance
      await tx.user.update({
        where: { id: userId },
        data: { balance: newBalance },
      });

      // Write ledger entry
      const transaction = await tx.walletTransaction.create({
        data: {
          userId,
          type: reason.includes('bet') ? 'bet' : reason.includes('win') ? 'win' : reason.includes('deposit') ? 'deposit' : reason.includes('refund') ? 'refund' : 'adjustment',
          amount,
          balanceAfter: newBalance,
          status: 'confirmed',
          reason,
          referenceId,
          gameId: gameId || null,
        },
      });

      return { transaction, newBalance };
    });
  }

  /**
   * Debit funds from a user's balance.
   * This is an internal service-to-service method — game modules call this.
   * Uses SELECT ... FOR UPDATE to prevent race conditions.
   * Idempotent via reference_id unique constraint.
   */
  async debit(
    userId: string,
    amount: Decimal,
    reason: string,
    referenceId: string,
    gameId?: string,
  ) {
    if (amount.lte(0)) {
      throw new BadRequestException('Debit amount must be positive');
    }

    return this.prisma.$transaction(async (tx) => {
      // Lock the user row
      const users = await tx.$queryRaw<{ id: string; balance: string }[]>`
        SELECT id, balance::text FROM users WHERE id = ${userId} FOR UPDATE
      `;
      const user = users[0];

      if (!user) {
        throw new BadRequestException('User not found');
      }

      const currentBalance = new Decimal(user.balance);
      if (currentBalance.lt(amount)) {
        throw new BadRequestException('Insufficient balance');
      }

      const newBalance = currentBalance.minus(amount);

      // Update cached balance
      await tx.user.update({
        where: { id: userId },
        data: { balance: newBalance },
      });

      // Write ledger entry
      const transaction = await tx.walletTransaction.create({
        data: {
          userId,
          type: reason.includes('bet') ? 'bet' : reason.includes('withdraw') ? 'withdraw' : 'adjustment',
          amount: amount.negated(),
          balanceAfter: newBalance,
          status: 'confirmed',
          reason,
          referenceId,
          gameId: gameId || null,
        },
      });

      return { transaction, newBalance };
    });
  }

  /**
   * Create a pending transaction (for deposits/withdrawals awaiting approval).
   */
  async createPendingTransaction(
    userId: string,
    type: TransactionType,
    amount: Decimal,
    reason: string,
    referenceId: string,
    paymentMethod?: string,
    paymentRef?: string,
    proofType?: string,
    proofContent?: string,
    proofFileUrl?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const users = await tx.$queryRaw<{ id: string; balance: string }[]>`
        SELECT id, balance::text FROM users WHERE id = ${userId} FOR UPDATE
      `;
      const user = users[0];

      if (!user) {
        throw new BadRequestException('User found');
      }

      const transaction = await tx.walletTransaction.create({
        data: {
          userId,
          type,
          amount,
          balanceAfter: user.balance,
          status: 'pending',
          reason,
          referenceId,
          paymentMethod: paymentMethod || null,
          paymentRef: paymentRef || null,
          proofType: proofType || null,
          proofContent: proofContent || null,
          proofFileUrl: proofFileUrl || null,
        },
      });

      return transaction;
    });
  }

  /**
   * Confirm a pending transaction and update balance.
   */
  async confirmTransaction(referenceId: string) {
    return this.prisma.$transaction(async (tx) => {
      const pending = await tx.walletTransaction.findUnique({
        where: { referenceId },
      });

      if (!pending) {
        throw new BadRequestException('Transaction not found');
      }

      if (pending.status !== 'pending') {
        throw new ConflictException('Transaction already processed');
      }

      // Lock user row
      const users = await tx.$queryRaw<{ id: string; balance: string }[]>`
        SELECT id, balance::text FROM users WHERE id = ${pending.userId} FOR UPDATE
      `;
      const user = users[0];

      const newBalance = new Decimal(user.balance).plus(pending.amount);

      await tx.user.update({
        where: { id: pending.userId },
        data: { balance: newBalance },
      });

      const updated = await tx.walletTransaction.update({
        where: { referenceId },
        data: {
          status: 'confirmed',
          balanceAfter: newBalance,
        },
      });

      return { transaction: updated, newBalance };
    });
  }

  /**
   * Reject a pending transaction.
   */
  async rejectTransaction(referenceId: string, reason?: string) {
    const pending = await this.prisma.walletTransaction.findUnique({
      where: { referenceId },
    });

    if (!pending) {
      throw new BadRequestException('Transaction not found');
    }

    if (pending.status !== 'pending') {
      throw new ConflictException('Transaction already processed');
    }

    return this.prisma.walletTransaction.update({
      where: { referenceId },
      data: {
        status: 'failed',
        adminNote: reason || null,
      },
    });
  }

  /**
   * Get user balance.
   */
  async getBalance(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { balance: true },
    });
    return user.balance;
  }

  /**
   * Get user transaction history (paginated).
   */
  async getTransactions(
    userId: string,
    page = 1,
    limit = 20,
  ) {
    const skip = (page - 1) * limit;

    const [transactions, total] = await Promise.all([
      this.prisma.walletTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.walletTransaction.count({
        where: { userId },
      }),
    ]);

    return {
      transactions: transactions.map((t) => ({
        ...t,
        amount: t.amount.toString(),
        balanceAfter: t.balanceAfter.toString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
