import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GamesRegistryService {
  constructor(private prisma: PrismaService) {}

  async getActiveGames() {
    return this.prisma.game.findMany({
      where: { status: 'active' },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        slug: true,
        displayName: true,
        description: true,
        status: true,
        type: true,
        iconUrl: true,
        sortOrder: true,
      },
    });
  }

  async getGameBySlug(slug: string) {
    const game = await this.prisma.game.findUnique({
      where: { slug },
    });

    if (!game) {
      throw new NotFoundException(`Game '${slug}' not found`);
    }

    return game;
  }

  async getAllGames() {
    return this.prisma.game.findMany({
      orderBy: { sortOrder: 'asc' },
    });
  }
}
