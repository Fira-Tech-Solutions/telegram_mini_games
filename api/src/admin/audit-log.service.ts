import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditLogService {
  constructor(private prisma: PrismaService) {}

  /**
   * Write an audit log entry manually.
   * Use this when the interceptor can't capture enough context (e.g., need to log a reason).
   */
  async log(params: {
    adminId: string;
    action: string;
    targetId?: string;
    reason?: string;
    metadata?: Record<string, any>;
  }) {
    await this.prisma.auditLog.create({
      data: {
        adminId: params.adminId,
        action: params.action,
        targetId: params.targetId || null,
        reason: params.reason || null,
        metadata: params.metadata || undefined,
      },
    });
  }
}
