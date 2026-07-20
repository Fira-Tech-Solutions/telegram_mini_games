import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from './audit-log.service';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';

@Injectable()
export class AdminAuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private auditLog: AuditLogService,
  ) {}

  /**
   * Admin login with username + password. Returns short-lived JWT.
   */
  async login(username: string, password: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { username } });
    if (!admin) throw new UnauthorizedException('Invalid credentials');

    const hash = createHash('sha256').update(password).digest('hex');
    if (hash !== admin.password) throw new UnauthorizedException('Invalid credentials');

    const payload = {
      sub: admin.id,
      telegramId: admin.telegramId?.toString() || '',
      type: 'admin' as const,
      role: admin.role,
    };

    const accessToken = this.jwtService.sign(payload, { expiresIn: '4h' });

    return {
      accessToken,
      admin: {
        id: admin.id,
        username: admin.username,
        role: admin.role,
      },
    };
  }

  /**
   * Verify admin PIN (for destructive actions).
   */
  async verifyPin(adminId: string, pin: string): Promise<boolean> {
    const admin = await this.prisma.adminUser.findUnique({ where: { id: adminId } });
    if (!admin) throw new UnauthorizedException('Admin not found');
    if (!admin.pinHash) throw new BadRequestException('PIN not set. Please set a PIN first.');

    const pinHash = createHash('sha256').update(pin).digest('hex');
    const stored = Buffer.from(admin.pinHash, 'hex');
    const provided = Buffer.from(pinHash, 'hex');

    if (stored.length !== provided.length || !timingSafeEqual(stored, provided)) {
      throw new UnauthorizedException('Invalid PIN');
    }

    return true;
  }

  /**
   * Set or change admin PIN.
   */
  async setPin(adminId: string, pin: string) {
    if (!pin || pin.length < 4 || pin.length > 6) {
      throw new BadRequestException('PIN must be 4-6 digits');
    }

    const pinHash = createHash('sha256').update(pin).digest('hex');

    await this.prisma.adminUser.update({
      where: { id: adminId },
      data: { pinHash },
    });

    return { success: true };
  }

  /**
   * Check if admin has a PIN set.
   */
  async hasPin(adminId: string): Promise<boolean> {
    const admin = await this.prisma.adminUser.findUnique({ where: { id: adminId } });
    return !!admin?.pinHash;
  }

  /**
   * Validate that an admin user exists and is active.
   */
  async validateAdmin(adminId: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { id: adminId } });
    if (!admin) throw new UnauthorizedException('Admin not found');
    return { id: admin.id, username: admin.username, role: admin.role };
  }
}
