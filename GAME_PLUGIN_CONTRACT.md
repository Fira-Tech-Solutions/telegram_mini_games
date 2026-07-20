# Game Plugin Contract

This document describes how to add a new game to the casino platform as an isolated plugin module.

## Architecture

The casino core handles authentication, wallet/ledger, deposits, withdrawals, and game registry. Games are **isolated NestJS modules** that plug into the core via a strict internal API contract. Games **never** directly access the database for financial operations — they always go through the `WalletService`.

## Directory Structure

Each game lives in its own directory under `api/src/games/<game-slug>/`:

```
api/src/games/
├── keno/
│   ├── keno.module.ts
│   ├── keno.controller.ts
│   ├── keno.service.ts
│   ├── keno.gateway.ts          # (for real-time games via WebSocket)
│   └── dto/
│       └── place-bet.dto.ts
├── bingo/
│   ├── bingo.module.ts
│   └── ...
└── aviator/
    ├── aviator.module.ts
    ├── aviator.gateway.ts
    └── ...
```

Frontend games live under `frontend/src/games/<game-slug>/` and are lazy-loaded.

## Required Steps to Add a Game

### 1. Register the Game in the Database

Add a seed entry or manual insert into the `games` table:

```sql
INSERT INTO games (id, slug, display_name, description, status, type, icon_url, sort_order)
VALUES (gen_random_uuid(), 'my-game', 'My Game', 'Description here', 'active', 'turn_based', '/icons/my-game.png', 10);
```

For real-time games (e.g., Aviator, Crash), use `type = 'real_time'`.

### 2. Create the NestJS Module

```typescript
// api/src/games/my-game/my-game.module.ts
import { Module } from '@nestjs/common';
import { WalletModule } from '../../wallet/wallet.module';
import { MyGameController } from './my-game.controller';
import { MyGameService } from './my-game.service';

@Module({
  imports: [WalletModule],
  controllers: [MyGameController],
  providers: [MyGameService],
})
export class MyGameModule {}
```

### 3. Register the Module in AppModule

Add the game module to `api/src/app.module.ts`:

```typescript
import { MyGameModule } from './games/my-game/my-game.module';

@Module({
  imports: [
    // ... existing modules
    MyGameModule,
  ],
})
export class AppModule {}
```

### 4. Implement the Game Service

The game service is the core game logic. It **must** use the `WalletService` for all balance operations.

```typescript
// api/src/games/my-game/my-game.service.ts
import { Injectable, BadRequestException } from '@nestjs/common';
import { WalletService } from '../../wallet/wallet.service';
import { Decimal } from '@prisma/client/runtime/library';
import { randomUUID } from 'crypto';

@Injectable()
export class MyGameService {
  constructor(private walletService: WalletService) {}

  /**
   * Place a bet. This is called when the player initiates a game round.
   * 
   * Steps:
   * 1. Validate the bet amount
   * 2. Debit the bet amount from the player's balance
   * 3. Return a bet_id that the client uses to track the round
   */
  async placeBet(userId: string, betAmount: number) {
    const amount = new Decimal(betAmount);
    
    if (amount.lte(0)) {
      throw new BadRequestException('Bet amount must be positive');
    }

    const referenceId = `bet_${randomUUID()}`;

    // Debit via wallet service — this handles locking and ledger
    const result = await this.walletService.debit(
      userId,
      amount,
      'bet',
      referenceId,
      // Pass the game ID if you have it
    );

    return {
      betId: referenceId,
      balance: result.newBalance.toString(),
    };
  }

  /**
   * Resolve a bet. This is called after the game round completes
   * to credit winnings (if any).
   * 
   * Steps:
   * 1. Compute the outcome (RNG, provably fair, etc.)
   * 2. If the player won, credit the payout
   * 3. Record the result
   */
  async resolveBet(userId: string, betId: string) {
    // Look up the bet to verify it exists and belongs to this user
    // Compute outcome
    // If won: credit via walletService.credit()
    // Return the result

    // Example for a simple 2x game:
    const won = Math.random() < 0.48; // house edge
    const payout = won ? new Decimal(2) : new Decimal(0);

    if (won) {
      const winReferenceId = `win_${betId}`;
      await this.walletService.credit(
        userId,
        payout,
        'win',
        winReferenceId,
      );
    }

    return {
      betId,
      won,
      payout: payout.toString(),
    };
  }
}
```

### 5. Create the Game Controller

All game endpoints must be protected with `JwtAuthGuard`. Client-submitted amounts are **never trusted** — the server reads balance and computes bet validity.

```typescript
// api/src/games/my-game/my-game.controller.ts
import { Controller, Post, Body, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { MyGameService } from './my-game.service';

@Controller('games/my-game')
export class MyGameController {
  constructor(private gameService: MyGameService) {}

  @Post('bet')
  @UseGuards(JwtAuthGuard)
  async placeBet(@Request() req, @Body() body: { amount: number }) {
    return this.gameService.placeBet(req.user.id, body.amount);
  }

  @Post('resolve')
  @UseGuards(JwtAuthGuard)
  async resolveBet(@Request() req, @Body() body: { betId: string }) {
    return this.gameService.resolveBet(req.user.id, body.betId);
  }
}
```

### 6. For Real-Time Games (WebSocket)

If the game is real-time (Aviator, Crash, etc.), create a Gateway:

```typescript
// api/src/games/aviator/aviator.gateway.ts
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ cors: { origin: '*' } })
export class AviatorGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    // Authenticate via JWT from handshake query
  }

  handleDisconnect(client: Socket) {
    // Cleanup
  }

  @SubscribeMessage('placeBet')
  async handlePlaceBet(client: Socket, payload: { amount: number }) {
    // Validate, debit, emit result
  }
}
```

### 7. Frontend Game Module

Create a frontend game under `frontend/src/games/<game-slug>/`:

```tsx
// frontend/src/games/my-game/index.tsx
import { lazy } from 'react';

const MyGame = lazy(() => import('./MyGame'));

export default MyGame;
```

Register it in the games menu — the shell dynamically imports from `frontend/src/games/<slug>/index.tsx`.

## Internal API Contract Summary

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/games/:slug/bet` | POST | JWT | Place a bet. Body: `{ amount }`. Returns `{ betId, balance }`. |
| `/api/games/:slug/resolve` | POST | JWT | Resolve a bet. Body: `{ betId }`. Returns `{ won, payout }`. |
| `/api/games/:slug/state` | GET | JWT | (Real-time only) Get current game state. |

## Rules (Non-Negotiable)

1. **Never trust client amounts.** The server determines bet amounts, payouts, and outcomes.
2. **All balance changes go through `WalletService.debit()` and `WalletService.credit()`.** Never write to `users.balance` or `wallet_transactions` directly.
3. **Use idempotent reference IDs.** Every wallet operation must have a unique `referenceId` to prevent double-processing.
4. **All game logic runs server-side.** The client only sends intents (e.g., "place bet"), never outcomes.
5. **Games are isolated modules.** They should not import other game modules. They may import core modules (Wallet, Config, Prisma).
6. **Frontend games are lazy-loaded.** They should be self-contained React components that communicate with the API only.

## Example: Adding Keno

See the full implementation in `api/src/games/keno/` for a complete reference.
