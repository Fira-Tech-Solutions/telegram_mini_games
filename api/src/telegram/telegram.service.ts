import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface TelegramApiResult {
  ok: boolean;
  result?: any;
  description?: string;
}

interface DepositRequestChannelData {
  depositId: string;
  userId: string;
  userName: string;
  amount: string;
  paymentMethod: string;
  score: number;
  smsText: string;
  matchBreakdown: string;
  status: 'pending_review' | 'auto_approved' | 'suspicious';
}

@Injectable()
export class TelegramService implements OnModuleInit {
  private readonly logger = new Logger(TelegramService.name);
  private botToken: string;
  private adminChannelId: string;
  private apiBase: string;

  constructor(private config: ConfigService) {}

  onModuleInit() {
    this.botToken = this.config.get<string>('TELEGRAM_BOT_TOKEN') || '';
    this.adminChannelId = this.config.get<string>('TELEGRAM_ADMIN_CHANNEL_ID') || '';
    this.apiBase = `https://api.telegram.org/bot${this.botToken}`;
  }

  /**
   * Send a raw Telegram Bot API request.
   */
  private async apiCall(method: string, body: Record<string, any>): Promise<TelegramApiResult> {
    try {
      const res = await fetch(`${this.apiBase}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json() as TelegramApiResult;
      if (!data.ok) {
        this.logger.error(`Telegram API error (${method}): ${data.description}`);
      }
      return data;
    } catch (error) {
      this.logger.error(`Telegram API call failed (${method}): ${error.message}`);
      return { ok: false, description: error.message };
    }
  }

  /**
   * Send a text message to any chat/channel.
   */
  async sendMessage(chatId: number | string, text: string, replyMarkup?: any): Promise<TelegramApiResult> {
    return this.apiCall('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  }

  /**
   * Edit a message in a channel/chat.
   */
  async editMessage(chatId: number | string, messageId: number, text: string, replyMarkup?: any): Promise<TelegramApiResult> {
    return this.apiCall('editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  }

  /**
   * Post deposit verification request to admin channel with inline buttons.
   */
  async postDepositRequest(data: DepositRequestChannelData): Promise<number | null> {
    if (!this.adminChannelId) {
      this.logger.warn('TELEGRAM_ADMIN_CHANNEL_ID not set, skipping channel post');
      return null;
    }

    const statusEmoji = {
      pending_review: '🔍',
      auto_approved: '✅',
      suspicious: '⚠️',
    };

    const statusText = {
      pending_review: 'Needs Review',
      auto_approved: 'Auto-Approved',
      suspicious: 'Suspicious',
    };

    const text = [
      `${statusEmoji[data.status]} <b>Deposit ${statusText[data.status]}</b>`,
      '',
      `👤 <b>User:</b> ${data.userName} (${data.userId})`,
      `💰 <b>Amount:</b> $${data.amount}`,
      `🏦 <b>Method:</b> ${data.paymentMethod}`,
      `📊 <b>Match Score:</b> ${data.score}/100`,
      '',
      `<b>Match Details:</b>`,
      `<code>${data.matchBreakdown}</code>`,
      '',
      `<b>User submitted SMS:</b>`,
      `<code>${data.smsText.substring(0, 300)}</code>`,
    ].join('\n');

    const inlineKeyboard: any = {};

    if (data.status === 'pending_review' || data.status === 'suspicious') {
      inlineKeyboard.inline_keyboard = [
        [
          { text: '✅ Approve', callback_data: `approve:${data.depositId}` },
          { text: '❌ Reject', callback_data: `reject:${data.depositId}` },
        ],
        [
          { text: '📋 View in Dashboard', web_app: { url: `${this.config.get<string>('TELEGRAM_MINI_APP_URL')}/admin?deposit=${data.depositId}` } },
        ],
      ];
    } else {
      inlineKeyboard.inline_keyboard = [
        [
          { text: '📋 View in Dashboard', web_app: { url: `${this.config.get<string>('TELEGRAM_MINI_APP_URL')}/admin?deposit=${data.depositId}` } },
        ],
      ];
    }

    const result = await this.sendMessage(this.adminChannelId, text, inlineKeyboard);

    if (result.ok && result.result) {
      return result.result.message_id;
    }
    return null;
  }

  /**
   * Post auto-approval confirmation to admin channel.
   */
  async postAutoApproval(data: DepositRequestChannelData): Promise<void> {
    await this.postDepositRequest(data);
  }

  /**
   * Post alert to admin channel.
   */
  async postAlert(message: string): Promise<void> {
    if (!this.adminChannelId) return;
    await this.sendMessage(this.adminChannelId, `🚨 <b>Alert</b>\n\n${message}`);
  }

  /**
   * Notify user via DM that their deposit was credited.
   */
  async notifyUserDepositCredited(chatId: number, amount: string): Promise<void> {
    await this.sendMessage(chatId, `🎉 Deposit of $${amount} has been verified and credited to your balance!`);
  }

  /**
   * Notify user via DM that their deposit needs manual review.
   */
  async notifyUserDepositPending(chatId: number, amount: string): Promise<void> {
    await this.sendMessage(chatId, `⏳ Your deposit of $${amount} is being verified. We'll notify you once it's processed.`);
  }
}
