import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { GamesRegistryService } from './games-registry.service';

@ApiTags('games')
@Controller('games')
export class GamesRegistryController {
  constructor(private gamesService: GamesRegistryService) {}

  @Get()
  @ApiOperation({ summary: 'List active games' })
  async getActiveGames() {
    return this.gamesService.getActiveGames();
  }
}
