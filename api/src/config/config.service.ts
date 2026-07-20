import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface PlatformConfigValues {
  min_deposit: number;
  max_deposit: number;
  min_withdraw: number;
  max_withdraw: number;
  daily_withdraw_limit: number;
}

@Injectable()
export class PlatformConfigService {
  constructor(private prisma: PrismaService) {}

  async get(key: string): Promise<string | null> {
    const config = await this.prisma.platformConfig.findUnique({
      where: { key },
    });
    return config?.value ?? null;
  }

  async getMany(keys: string[]): Promise<Record<string, string>> {
    const configs = await this.prisma.platformConfig.findMany({
      where: { key: { in: keys } },
    });
    return Object.fromEntries(configs.map((c) => [c.key, c.value]));
  }

  async getAll(): Promise<Record<string, string>> {
    const configs = await this.prisma.platformConfig.findMany();
    return Object.fromEntries(configs.map((c) => [c.key, c.value]));
  }

  async set(key: string, value: string) {
    return this.prisma.platformConfig.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }

  async getConfigLimits(): Promise<PlatformConfigValues> {
    const raw = await this.getMany([
      'min_deposit',
      'max_deposit',
      'min_withdraw',
      'max_withdraw',
      'daily_withdraw_limit',
    ]);

    return {
      min_deposit: parseFloat(raw.min_deposit || '10'),
      max_deposit: parseFloat(raw.max_deposit || '10000'),
      min_withdraw: parseFloat(raw.min_withdraw || '50'),
      max_withdraw: parseFloat(raw.max_withdraw || '5000'),
      daily_withdraw_limit: parseFloat(raw.daily_withdraw_limit || '10000'),
    };
  }
}
