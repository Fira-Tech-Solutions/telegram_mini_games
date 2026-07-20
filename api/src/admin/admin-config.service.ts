import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuthService } from './admin-auth.service';
import { AuditLogService } from './audit-log.service';

@Injectable()
export class AdminConfigService {
  constructor(
    private prisma: PrismaService,
    private adminAuth: AdminAuthService,
    private auditLog: AuditLogService,
  ) {}

  async getAll() {
    const configs = await this.prisma.platformConfig.findMany();
    return configs.reduce((acc, c) => {
      acc[c.key] = c.value;
      return acc;
    }, {} as Record<string, string>);
  }

  async update(params: {
    minDeposit?: string;
    maxDeposit?: string;
    minWithdraw?: string;
    maxWithdraw?: string;
    dailyWithdrawLimit?: string;
    adminId: string;
    pin: string;
  }) {
    const { adminId, pin, ...updates } = params;
    await this.adminAuth.verifyPin(adminId, pin);

    const before = await this.getAll();

    const entries = Object.entries(updates).filter(([_, v]) => v !== undefined);

    for (const [key, value] of entries) {
      await this.prisma.platformConfig.upsert({
        where: { key },
        update: { value: String(value) },
        create: { key, value: String(value) },
      });
    }

    const after = await this.getAll();

    await this.auditLog.log({
      adminId,
      action: 'config_update',
      metadata: { before, after, changedKeys: entries.map(([k]) => k) },
    });

    return after;
  }
}
