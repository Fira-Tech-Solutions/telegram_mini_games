import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import type { Request, Response } from 'express';
import { Bot, Context, InlineKeyboard, webhookCallback } from 'grammy';
import { DepositsWithdrawalsService } from '../deposits-withdrawals/deposits-withdrawals.service';

@Injectable()
export class BotService implements OnModuleInit {
  private readonly logger = new Logger(BotService.name);
  private bot: Bot | null = null;
  private webhookHandler: ((req: Request, res: Response) => Promise<void>) | null = null;
  private webhookSecret = '';

  constructor(
    private readonly config: ConfigService,
    private readonly depositsWithdrawals: DepositsWithdrawalsService,
  ) {}

  async onModuleInit() {
    const token =
      this.config.get<string>('BOT_TOKEN') ||
      this.config.get<string>('TELEGRAM_BOT_TOKEN') ||
      '';
    const required = this.config.get<string>('BOT_REQUIRED') === 'true';

    if (!token) {
      if (required) {
        throw new Error('BOT_TOKEN is required when BOT_REQUIRED=true');
      }
      this.logger.warn('BOT_TOKEN not set; Telegram bot webhook handler disabled');
      return;
    }

    this.webhookSecret = this.config.get<string>('BOT_WEBHOOK_SECRET') || '';
    const bot = new Bot(token);
    this.registerHandlers(bot);
    this.bot = bot;

    this.webhookHandler = webhookCallback(
      bot,
      'express',
      this.webhookSecret ? { secretToken: this.webhookSecret } : undefined,
    );

    this.logger.log('Telegram BotModule initialized in webhook mode');

    if (this.config.get<string>('BOT_SET_WEBHOOK_ON_BOOT') === 'true') {
      try {
        const res = await this.registerWebhook();
        this.logger.log(`Telegram webhook registered: ${res.webhookUrl}`);
      } catch (err) {
        this.logger.error(`Failed to register Telegram webhook on boot: ${(err as Error).message}`);
      }
    }
  }

  private getMiniAppUrl(): string {
    return (
      this.config.get<string>('TELEGRAM_MINI_APP_URL') ||
      this.config.get<string>('MINI_APP_URL') ||
      ''
    );
  }

  private getAdminGroupId(): string {
    return this.config.get<string>('TELEGRAM_ADMIN_CHANNEL_ID') || '';
  }

  private getActorLabel(ctx: Context): string {
    const from = ctx.from;
    if (!from) return 'admin';
    return from.username ? `@${from.username}` : from.first_name;
  }

  private async appendResolutionStatus(ctx: Context, statusLine: string) {
    const msg = ctx.callbackQuery?.message;
    if (!msg) return;

    if ('caption' in msg && msg.caption !== undefined) {
      const updatedCaption = `${msg.caption}\n\n${statusLine}`.slice(0, 1024);
      await ctx
        .editMessageCaption({
          caption: updatedCaption,
          reply_markup: { inline_keyboard: [] },
        })
        .catch(() => {});
    } else if ('text' in msg && msg.text !== undefined) {
      await ctx
        .editMessageText(`${msg.text}\n\n${statusLine}`, {
          reply_markup: { inline_keyboard: [] },
        })
        .catch(() => {});
    }
  }

  private async handleAdminCallback(
    ctx: Context,
    action: () => Promise<unknown>,
    answerText: string,
    statusLinePrefix: string,
  ) {
    const adminGroupId = this.getAdminGroupId();
    if (adminGroupId && String(ctx.chat?.id || '') !== adminGroupId) {
      await ctx.answerCallbackQuery({ text: 'Unauthorized chat', show_alert: true });
      return;
    }

    try {
      await action();
      await ctx.answerCallbackQuery(answerText);
      await this.appendResolutionStatus(ctx, `${statusLinePrefix} by ${this.getActorLabel(ctx)}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Action failed';
      await ctx.answerCallbackQuery({
        text: `❌ Error: ${message}`.slice(0, 200),
        show_alert: true,
      });
    }
  }

  private registerHandlers(bot: Bot) {
    bot.catch((err) => {
      this.logger.error(
        `Bot error handling update ${err.ctx.update.update_id}: ${err.error}`,
      );
    });

    bot.command('start', (ctx) => {
      const miniAppUrl = this.getMiniAppUrl();
      if (miniAppUrl) {
        const keyboard = new InlineKeyboard().webApp('Play', miniAppUrl);
        return ctx.reply(
          'Welcome to the Casino! Tap the button below to open the app.',
          { reply_markup: keyboard },
        );
      }
      return ctx.reply('Welcome to the Casino!');
    });

    bot.command('chatid', (ctx) => {
      return ctx.reply(`Chat ID: \`${ctx.chat.id}\``, { parse_mode: 'Markdown' });
    });

    bot.on('my_chat_member', (ctx) => {
      this.logger.log(
        `Bot membership updated in chat "${ctx.chat.title || ctx.chat.id}" (${ctx.chat.type}): id=${ctx.chat.id}`,
      );
    });

    bot.callbackQuery(/^(?:dep_approve|approve):(.+)$/, (ctx) =>
      this.handleAdminCallback(
        ctx,
        () => this.depositsWithdrawals.approveDepositRequest(ctx.match[1]),
        '✅ Deposit confirmed and credited!',
        '✅ DEPOSIT CONFIRMED',
      ),
    );

    bot.callbackQuery(/^(?:dep_reject|reject):(.+)$/, (ctx) =>
      this.handleAdminCallback(
        ctx,
        () =>
          this.depositsWithdrawals.rejectDepositRequest(
            ctx.match[1],
            'Rejected via Telegram admin group',
          ),
        '❌ Deposit rejected',
        '❌ DEPOSIT REJECTED',
      ),
    );

    bot.callbackQuery(/^wth_approve:(.+)$/, (ctx) =>
      this.handleAdminCallback(
        ctx,
        () => this.depositsWithdrawals.approveWithdrawalById(ctx.match[1]),
        '✅ Withdrawal marked as succeeded!',
        '✅ WITHDRAW SUCCEEDED',
      ),
    );

    bot.callbackQuery(/^wth_reject:(.+)$/, (ctx) =>
      this.handleAdminCallback(
        ctx,
        () =>
          this.depositsWithdrawals.rejectWithdrawalById(
            ctx.match[1],
            'Rejected via Telegram admin group',
          ),
        '❌ Withdrawal rejected',
        '❌ WITHDRAW REJECTED',
      ),
    );

    bot.on('callback_query:data', (ctx) => {
      return ctx.answerCallbackQuery();
    });
  }

  async handleWebhook(req: Request, res: Response) {
    if (!this.webhookHandler) {
      return res.status(503).json({
        ok: false,
        message: 'Telegram bot is not configured (missing BOT_TOKEN)',
      });
    }

    if (this.webhookSecret) {
      const provided = req.header('X-Telegram-Bot-Api-Secret-Token') || '';
      const a = Buffer.from(provided);
      const b = Buffer.from(this.webhookSecret);
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        return res.status(401).send('secret token is wrong');
      }
    }

    return this.webhookHandler(req, res);
  }

  async registerWebhook(customUrl?: string) {
    if (!this.bot) {
      throw new BadRequestException('Telegram bot is not configured (missing BOT_TOKEN)');
    }

    const baseUrl = (
      this.config.get<string>('API_BASE_URL') || ''
    ).replace(/\/+$/, '');
    const webhookUrl =
      customUrl?.trim() ||
      this.config.get<string>('BOT_WEBHOOK_URL') ||
      (baseUrl ? `${baseUrl}/bot/webhook` : '');

    if (!webhookUrl || !/^https:\/\//i.test(webhookUrl)) {
      throw new BadRequestException(
        'A valid HTTPS webhook URL (API_BASE_URL or BOT_WEBHOOK_URL) is required',
      );
    }

    await this.bot.api.setWebhook(
      webhookUrl,
      this.webhookSecret ? { secret_token: this.webhookSecret } : undefined,
    );

    return {
      ok: true,
      webhookUrl,
      hasSecretToken: Boolean(this.webhookSecret),
    };
  }
}
