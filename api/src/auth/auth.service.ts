import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { validateTelegramInitData } from './telegram-initdata.util';

export interface JwtPayload {
  sub: string;
  telegramId: string;
  type: 'user' | 'admin';
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private config: ConfigService,
  ) {}

  async adminLogin(username: string, password: string) {
    const admin = await this.prisma.adminUser.findUnique({
      where: { username },
    });

    if (!admin) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordHash = createHash('sha256').update(password).digest('hex');
    if (admin.password !== passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload: JwtPayload = {
      sub: admin.id,
      telegramId: '',
      type: 'admin',
    };

    const accessToken = this.jwtService.sign(payload, { expiresIn: '24h' });

    return {
      accessToken,
      admin: {
        id: admin.id,
        username: admin.username,
        role: admin.role,
      },
    };
  }

  async validateTelegramInitData(initDataRaw: string) {
    const botToken =
      this.config.get<string>('BOT_TOKEN') ||
      this.config.get<string>('TELEGRAM_BOT_TOKEN') ||
      '';
    const result = validateTelegramInitData(initDataRaw, botToken);

    if (!result.valid) {
      throw new UnauthorizedException(result.error);
    }

    const tgUser = result.data.user;
    if (!tgUser || tgUser.is_bot) {
      throw new UnauthorizedException('Invalid user in initData');
    }

    // Upsert user
    const user = await this.prisma.user.upsert({
      where: { telegramId: BigInt(tgUser.id) },
      update: {
        username: tgUser.username || null,
        firstName: tgUser.first_name,
        lastName: tgUser.last_name || null,
        photoUrl: tgUser.photo_url || null,
      },
      create: {
        telegramId: BigInt(tgUser.id),
        username: tgUser.username || null,
        firstName: tgUser.first_name,
        lastName: tgUser.last_name || null,
        photoUrl: tgUser.photo_url || null,
      },
    });

    // Check if user is an admin
    const adminUser = await this.prisma.adminUser.findUnique({
      where: { telegramId: BigInt(tgUser.id) },
    });

    // Issue JWT - use adminUser.id if user is admin, otherwise use user.id
    const payload: JwtPayload = {
      sub: adminUser ? adminUser.id : user.id,
      telegramId: user.telegramId.toString(),
      type: adminUser ? 'admin' : 'user',
    };

    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      isAdmin: !!adminUser,
      user: {
        id: user.id,
        telegramId: user.telegramId.toString(),
        username: user.username,
        firstName: user.firstName,
        lastName: user.lastName,
        photoUrl: user.photoUrl,
        balance: user.balance.toString(),
      },
    };
  }
}
