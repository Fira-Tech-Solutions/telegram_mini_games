import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuthService } from './admin-auth.service';
import { AuditLogService } from './audit-log.service';

@Injectable()
export class AdminUsersService {
  constructor(
    private prisma: PrismaService,
    private adminAuth: AdminAuthService,
    private auditLog: AuditLogService,
  ) {}

  async list(params: { search?: string; page?: number; limit?: number }) {
    const { search, page = 1, limit = 20 } = params;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (search) {
      where.OR = [
        { username: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { telegramId: { equals: BigInt(search) || undefined } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: {
          _count: { select: { transactions: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map((u) => ({
        id: u.id,
        telegramId: u.telegramId.toString(),
        username: u.username,
        firstName: u.firstName,
        balance: u.balance.toString(),
        status: u.status,
        transactionCount: u._count.transactions,
        createdAt: u.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getDetail(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        _count: { select: { transactions: true, bets: true } },
        transactions: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!user) throw new NotFoundException('User not found');

    return {
      id: user.id,
      telegramId: user.telegramId.toString(),
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      photoUrl: user.photoUrl,
      balance: user.balance.toString(),
      status: user.status,
      transactionCount: user._count.transactions,
      betCount: user._count.bets,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      recentTransactions: user.transactions.map((t) => ({
        ...t,
        amount: t.amount.toString(),
        balanceAfter: t.balanceAfter.toString(),
      })),
    };
  }

  async freeze(id: string, adminId: string, pin: string, reason: string) {
    await this.adminAuth.verifyPin(adminId, pin);

    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (user.status === 'banned') throw new BadRequestException('Cannot freeze a banned user');

    await this.prisma.user.update({
      where: { id },
      data: { status: 'frozen' },
    });

    await this.auditLog.log({
      adminId,
      action: 'user_freeze',
      targetId: id,
      reason,
      metadata: { telegramId: user.telegramId.toString(), username: user.username },
    });

    return { success: true, status: 'frozen' };
  }

  async unfreeze(id: string, adminId: string, pin: string) {
    await this.adminAuth.verifyPin(adminId, pin);

    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    await this.prisma.user.update({
      where: { id },
      data: { status: 'active' },
    });

    await this.auditLog.log({
      adminId,
      action: 'user_unfreeze',
      targetId: id,
      metadata: { telegramId: user.telegramId.toString(), username: user.username },
    });

    return { success: true, status: 'active' };
  }

  async ban(id: string, adminId: string, pin: string, reason: string) {
    await this.adminAuth.verifyPin(adminId, pin);

    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    await this.prisma.user.update({
      where: { id },
      data: { status: 'banned' },
    });

    await this.auditLog.log({
      adminId,
      action: 'user_ban',
      targetId: id,
      reason,
      metadata: { telegramId: user.telegramId.toString(), username: user.username },
    });

    return { success: true, status: 'banned' };
  }
}
