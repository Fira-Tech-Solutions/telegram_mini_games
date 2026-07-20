import { SetMetadata } from '@nestjs/common';

export const AUDIT_ACTION_KEY = 'audit_action';
export const AUDIT_TARGET_KEY = 'audit_target';

export interface AuditAction {
  action: string;
  /**
   * Function to extract the target ID from the request/response.
   * Receives (request, response) and returns the target ID string.
   */
  targetExtractor?: (req: any, res: any) => string;
}

/**
 * Decorator to mark an admin endpoint as requiring audit logging.
 * The interceptor will write to admin_audit_log after the handler executes.
 *
 * @example
 * @AuditLog({ action: 'approve_deposit', targetExtractor: (req) => req.params.id })
 * async approveDeposit(@Param('id') id: string) { ... }
 */
export const AuditLog = (action: AuditAction) =>
  SetMetadata(AUDIT_ACTION_KEY, action);
