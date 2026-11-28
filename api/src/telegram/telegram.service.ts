import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { basename, join } from 'path';

interface TelegramApiResult {
  ok: boolean;
  result?: any;
  description?: string;
}

export interface DepositRequestChannelData {
  depositId: string;
  depositReference?: string;
  userId: string;
  userName: string;
  username?: string | null;
  telegramId?: string | null;
  amount: string;
  paymentMethod: string;
  proofType?: 'screenshot' | 'sms_text' | 'legacy';
  proofFileUrl?: string | null;
  parsedTxnId?: string | null;
  score: number;
  smsText: string;
  matchBreakdown: string;
  status: 'pending_review' | 'pending_match' | 'auto_approved' | 'suspicious';
}

export interface WithdrawalRequestChannelData {
  transactionId: string;
  referenceId: string;
  userId: string;
  userName: string;
  username?: string | null;
  telegramId?: string | null;
  currentBalance: string;
  amount: string;
  paymentMethod?: string | null;
  accountName?: string | null;
  accountNumber?: string | null;
}

@Injectable()
export class TelegramService implements OnModuleInit {
  private readonly logger = new Logger(TelegramService.name);
  private botToken = '';
  private adminChannelId = '';
  private apiBase = '';

  constructor(private config: ConfigService) {}

  onModuleInit() {
    this.botToken =
      this.config.get<string>('BOT_TOKEN') ||
      this.config.get<string>('TELEGRAM_BOT_TOKEN') ||
      '';
    this.adminChannelId = this.config.get<string>('TELEGRAM_ADMIN_CHANNEL_ID') || '';
    this.apiBase = `https://api.telegram.org/bot${this.botToken}`;
  }

  private getAdminChatId(): string {
    return this.config.get<string>('TELEGRAM_ADMIN_CHANNEL_ID') || this.adminChannelId || '';
  }

  private getApiBase(): string {
    const token =
      this.config.get<string>('BOT_TOKEN') ||
      this.config.get<string>('TELEGRAM_BOT_TOKEN') ||
      this.botToken;
    return `https://api.telegram.org/bot${token}`;
  }

  private escapeHtml(value: string | number | null | undefined): string {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private formatPaymentMethod(method?: string | null): string {
    if (!method) return 'Not specified';
    const labels: Record<string, string> = {
      telebirr: 'TeleBirr',
      cbe: 'CBE (Commercial Bank of Ethiopia)',
      'cbe-birr': 'CBE Birr',
    };
    return labels[method.toLowerCase()] || method;
  }

  private resolveUploadPath(proofFileUrl: string): string | null {
    const relativePath = proofFileUrl.replace(/^\/+/, '');
    const candidates = [
      join(__dirname, '..', '..', relativePath),
      join(__dirname, '..', '..', '..', relativePath),
      join(process.cwd(), relativePath),
      join(process.cwd(), 'dist', relativePath),
    ];
    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  /**
   * Send a raw Telegram Bot API request.
   */
  private async apiCall(method: string, body: Record<string, any>): Promise<TelegramApiResult> {
    try {
      const res = await fetch(`${this.getApiBase()}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as TelegramApiResult;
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
   * Send a photo from disk with HTML caption and optional inline keyboard.
   */
  async sendPhotoFromPath(
    chatId: number | string,
    filePath: string,
    caption: string,
    replyMarkup?: any,
  ): Promise<TelegramApiResult> {
    try {
      const fileBuffer = await readFile(filePath);
      const formData = new FormData();
      formData.append('chat_id', String(chatId));
      formData.append('photo', new Blob([fileBuffer]), basename(filePath));
      formData.append('caption', caption.slice(0, 1024));
      formData.append('parse_mode', 'HTML');
      if (replyMarkup) {
        formData.append('reply_markup', JSON.stringify(replyMarkup));
      }

      const res = await fetch(`${this.getApiBase()}/sendPhoto`, {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as TelegramApiResult;
      if (!data.ok) {
        this.logger.error(`Telegram API error (sendPhoto): ${data.description}`);
      }
      return data;
    } catch (error) {
      this.logger.error(`Telegram sendPhoto failed: ${error.message}`);
      return { ok: false, description: error.message };
    }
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
   * Post deposit verification request (with screenshot image if present) to admin group with inline buttons.
   */
  async postDepositRequest(data: DepositRequestChannelData): Promise<number | null> {
    const adminChatId = this.getAdminChatId();
    if (!adminChatId) {
      this.logger.warn('TELEGRAM_ADMIN_CHANNEL_ID not set, skipping admin group post');
      return null;
    }

    const statusEmoji: Record<DepositRequestChannelData['status'], string> = {
      pending_review: '🔍',
      pending_match: '⏳',
      auto_approved: '✅',
      suspicious: '⚠️',
    };

    const statusText: Record<DepositRequestChannelData['status'], string> = {
      pending_review: 'Needs Manual Review',
      pending_match: 'Awaiting Bank SMS / Confirmation',
      auto_approved: 'Auto-Approved',
      suspicious: 'Suspicious — Needs Review',
    };

    const proofLabel =
      data.proofType === 'screenshot'
        ? 'Screenshot Upload'
        : data.proofType === 'sms_text'
          ? 'SMS Text Proof'
          : 'Deposit Proof';

    const userHandle = data.username ? ` (@${this.escapeHtml(data.username)})` : '';
    const tgIdLine = data.telegramId ? `🆔 <b>Telegram ID:</b> <code>${this.escapeHtml(data.telegramId)}</code>` : '';
    const refLine = data.depositReference
      ? `🔖 <b>Reference:</b> <code>${this.escapeHtml(data.depositReference)}</code>`
      : `🔖 <b>Request ID:</b> <code>${this.escapeHtml(data.depositId)}</code>`;

    const lines = [
      `📥 <b>REQUEST TYPE: DEPOSIT</b>`,
      `${statusEmoji[data.status]} <b>Status:</b> ${statusText[data.status]}`,
      `📎 <b>Proof Type:</b> ${proofLabel}`,
      '',
      `👤 <b>User:</b> ${this.escapeHtml(data.userName)}${userHandle}`,
      ...(tgIdLine ? [tgIdLine] : []),
      `💰 <b>Amount:</b> ${this.escapeHtml(data.amount)} ETB`,
      `🏦 <b>Method:</b> ${this.escapeHtml(this.formatPaymentMethod(data.paymentMethod))}`,
      refLine,
      ...(data.parsedTxnId ? [`🧾 <b>Txn ID:</b> <code>${this.escapeHtml(data.parsedTxnId)}</code>`] : []),
      ...(data.score > 0 ? [`📊 <b>Match Score:</b> ${data.score}/100`] : []),
    ];

    if (data.matchBreakdown && data.matchBreakdown !== 'N/A') {
      lines.push('', `<b>Match Details:</b>`, `<code>${this.escapeHtml(data.matchBreakdown)}</code>`);
    }

    if (data.smsText && data.proofType !== 'screenshot') {
      lines.push('', `<b>Submitted SMS / Note:</b>`, `<code>${this.escapeHtml(data.smsText.substring(0, 350))}</code>`);
    }

    const text = lines.join('\n');

    const replyMarkup =
      data.status !== 'auto_approved'
        ? {
            inline_keyboard: [
              [
                { text: '✅ Confirm Deposit', callback_data: `dep_approve:${data.depositId}` },
                { text: '❌ Reject', callback_data: `dep_reject:${data.depositId}` },
              ],
            ],
          }
        : undefined;

    if (data.proofFileUrl) {
      if (/^https?:\/\//i.test(data.proofFileUrl)) {
        const photoResult = await this.apiCall('sendPhoto', {
          chat_id: adminChatId,
          photo: data.proofFileUrl,
          caption: text.slice(0, 1024),
          parse_mode: 'HTML',
          ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
        });
        if (photoResult.ok && photoResult.result) {
          return photoResult.result.message_id;
        }
        lines.push('', `🖼 <b>Screenshot:</b> ${this.escapeHtml(data.proofFileUrl)}`);
      } else {
        const localPath = this.resolveUploadPath(data.proofFileUrl);
        if (localPath) {
          const photoResult = await this.sendPhotoFromPath(adminChatId, localPath, text, replyMarkup);
          if (photoResult.ok && photoResult.result) {
            return photoResult.result.message_id;
          }
        } else {
          this.logger.warn(`Screenshot file not found on disk: ${data.proofFileUrl}`);
        }
      }
    }

    const result = await this.sendMessage(adminChatId, lines.join('\n'), replyMarkup);
    if (result.ok && result.result) {
      return result.result.message_id;
    }
    return null;
  }

  /**
   * Post withdrawal request to admin group with full payout details and action buttons.
   */
  async postWithdrawalRequest(data: WithdrawalRequestChannelData): Promise<number | null> {
    const adminChatId = this.getAdminChatId();
    if (!adminChatId) {
      this.logger.warn('TELEGRAM_ADMIN_CHANNEL_ID not set, skipping withdrawal group post');
      return null;
    }

    const userHandle = data.username ? ` (@${this.escapeHtml(data.username)})` : '';
    const lines = [
      `📤 <b>REQUEST TYPE: WITHDRAWAL</b>`,
      `⏳ <b>Status:</b> Pending Payout`,
      '',
      `👤 <b>User:</b> ${this.escapeHtml(data.userName)}${userHandle}`,
      ...(data.telegramId ? [`🆔 <b>Telegram ID:</b> <code>${this.escapeHtml(data.telegramId)}</code>`] : []),
      `💳 <b>Current Balance:</b> ${this.escapeHtml(data.currentBalance)} ETB`,
      `💸 <b>Withdraw Amount:</b> <b>${this.escapeHtml(data.amount)} ETB</b>`,
      '',
      `🏦 <b>Payout Method:</b> ${this.escapeHtml(this.formatPaymentMethod(data.paymentMethod))}`,
      `📛 <b>Account Name:</b> ${this.escapeHtml(data.accountName || 'Not provided')}`,
      `🔢 <b>Account Number:</b> <code>${this.escapeHtml(data.accountNumber || 'Not provided')}</code>`,
      `🔖 <b>Reference:</b> <code>${this.escapeHtml(data.referenceId)}</code>`,
    ];

    const replyMarkup = {
      inline_keyboard: [
        [
          { text: '✅ Withdraw Succeeded', callback_data: `wth_approve:${data.transactionId}` },
          { text: '❌ Reject', callback_data: `wth_reject:${data.transactionId}` },
        ],
      ],
    };

    const result = await this.sendMessage(adminChatId, lines.join('\n'), replyMarkup);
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
    const adminChatId = this.getAdminChatId();
    if (!adminChatId) return;
    await this.sendMessage(adminChatId, `🚨 <b>Alert</b>\n\n${this.escapeHtml(message)}`);
  }

  /**
   * Notify user via DM that their deposit was credited.
   */
  async notifyUserDepositCredited(chatId: number, amount: string): Promise<void> {
    await this.sendMessage(chatId, `🎉 Deposit of ${this.escapeHtml(amount)} ETB has been verified and credited to your balance!`);
  }

  /**
   * Notify user via DM that their deposit needs manual review.
   */
  async notifyUserDepositPending(chatId: number, amount: string): Promise<void> {
    await this.sendMessage(chatId, `⏳ Your deposit of ${this.escapeHtml(amount)} ETB is being verified. We'll notify you once it's processed.`);
  }

  /**
   * Notify user via DM that their deposit was rejected.
   */
  async notifyUserDepositRejected(chatId: number, amount: string, reason?: string): Promise<void> {
    const reasonText = reason ? `\nReason: ${this.escapeHtml(reason)}` : '';
    await this.sendMessage(chatId, `❌ Your deposit request of ${this.escapeHtml(amount)} ETB was rejected.${reasonText}`);
  }

  /**
   * Notify user via DM that their withdrawal succeeded.
   */
  async notifyUserWithdrawalSucceeded(chatId: number, amount: string, paymentMethod?: string | null): Promise<void> {
    const methodText = paymentMethod ? ` via ${this.escapeHtml(this.formatPaymentMethod(paymentMethod))}` : '';
    await this.sendMessage(chatId, `✅ Your withdrawal of ${this.escapeHtml(amount)} ETB${methodText} has succeeded and been sent!`);
  }

  /**
   * Notify user via DM that their withdrawal was rejected.
   */
  async notifyUserWithdrawalRejected(chatId: number, amount: string, reason?: string): Promise<void> {
    const reasonText = reason ? `\nReason: ${this.escapeHtml(reason)}` : '';
    await this.sendMessage(chatId, `❌ Your withdrawal request of ${this.escapeHtml(amount)} ETB was rejected.${reasonText}`);
  }
}
