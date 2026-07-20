# Telegram Mini App Casino

A Telegram Mini App casino gaming platform with authentication, wallet/ledger, deposits, withdrawals, and a game-plugin registry.

## Tech Stack

- **Backend:** NestJS + TypeScript
- **Database:** PostgreSQL (Prisma ORM)
- **Cache:** Redis
- **Frontend:** React + Vite + TailwindCSS
- **Bot:** Grammy
- **Infrastructure:** Docker Compose (PostgreSQL + Redis only)

## Quick Start

### Prerequisites

- Node.js 20+
- Docker and Docker Compose (for PostgreSQL + Redis)
- A Telegram Bot Token (from [@BotFather](https://t.me/BotFather))

### Setup

1. Clone and configure:
   ```bash
   cp .env.example .env
   # Edit .env with your Telegram bot token and other settings
   ```

2. Start infrastructure (PostgreSQL + Redis):
   ```bash
   docker-compose up -d
   ```

3. Install and run the API:
   ```bash
   cd api
   npm install
   npx prisma migrate dev --name init
   npx prisma generate
   npx ts-node prisma/seed.ts
   npm run start:dev
   ```

4. In a new terminal, install and run the frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

5. In a new terminal, install and run the bot:
   ```bash
   cd bot
   npm install
   npm run start:dev
   ```

6. Access the services:
   - **Frontend:** http://localhost:5173
   - **API:** http://localhost:3000
   - **API Docs:** http://localhost:3000/docs

## Project Structure

```
├── api/                    # NestJS backend
│   ├── prisma/             # Schema, migrations, seed
│   └── src/
│       ├── auth/           # Telegram auth + JWT
│       ├── wallet/         # Balance + ledger
│       ├── config/         # Platform config
│       ├── deposits-withdrawals/
│       ├── games-registry/ # Game metadata
│       └── users/          # User profiles
├── frontend/               # React + Vite
│   └── src/
│       ├── api/            # API client
│       ├── components/     # Shared components
│       ├── games/          # Game modules (lazy-loaded)
│       ├── hooks/          # React hooks
│       └── screens/        # App screens
├── bot/                    # Telegram bot (Grammy)
├── docker-compose.yml      # PostgreSQL + Redis only
└── GAME_PLUGIN_CONTRACT.md # How to add new games
```

## API Endpoints

### Auth
- `POST /api/auth/telegram` — Authenticate with Telegram initData

### Wallet
- `GET /api/wallet/balance` — Get current balance
- `GET /api/wallet/transactions` — Transaction history (paginated)

### Config
- `GET /api/config/limits` — Get deposit/withdraw limits

### Deposits
- `POST /api/deposits/request` — Request a deposit
- `GET /api/admin/deposits/pending` — List pending deposits (admin)
- `POST /api/admin/deposits/:ref/approve` — Approve deposit (admin)
- `POST /api/admin/deposits/:ref/reject` — Reject deposit (admin)

### Withdrawals
- `POST /api/withdrawals/request` — Request a withdrawal
- `GET /api/admin/withdrawals/pending` — List pending withdrawals (admin)
- `POST /api/admin/withdrawals/:ref/approve` — Approve withdrawal (admin)
- `POST /api/admin/withdrawals/:ref/reject` — Reject withdrawal (admin)

### Games
- `GET /api/games` — List active games

### Users
- `GET /api/users/me` — Current user profile

## Adding a Game

See [GAME_PLUGIN_CONTRACT.md](./GAME_PLUGIN_CONTRACT.md) for the complete guide.

## Default Credentials

- **Admin:** `admin` / `admin123`
- **Test users:** Pre-seeded with balances

## Environment Variables

See `.env.example` for all required variables.
