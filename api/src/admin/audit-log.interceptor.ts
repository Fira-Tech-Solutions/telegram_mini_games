import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable, tap, catchError } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { AUDIT_ACTION_KEY, AuditAction } from './audit-log.decorator';
import { Reflector } from '@nestjs/core';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const auditMeta = this.reflector.get<AuditAction>(AUDIT_ACTION_KEY, context.getHandler());
    if (!auditMeta) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const adminId = request.user?.id;

    return next.handle().pipe(
      tap(async (response) => {
        if (!adminId) return;

        const targetId = auditMeta.targetExtractor
          ? auditMeta.targetExtractor(request, response)
          : request.params?.id || null;

        try {
          await this.prisma.auditLog.create({
            data: {
              adminId,
              action: auditMeta.action,
              targetId,
              metadata: response ? JSON.parse(JSON.stringify(response)) : null,
            },
          });
        } catch (err) {
          // Don't let audit failures break the main request
          console.error('Audit log write failed:', err.message);
        }
      }),
      catchError(async (err) => {
        // Log failed actions too
        if (adminId) {
          try {
            await this.prisma.auditLog.create({
              data: {
                adminId,
                action: auditMeta.action,
                targetId: request.params?.id || null,
                reason: err.message,
                metadata: { error: true, statusCode: err.status || 500 },
              },
            });
          } catch { /* swallow */ }
        }
        throw err;
      }),
    );
  }
}
