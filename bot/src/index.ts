import * as dotenv from 'dotenv';
import * as path from 'path';
import { Bot, InlineKeyboard } from 'grammy';

dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN is not set');
  process.exit(1);
}

const miniAppUrl = process.env.TELEGRAM_MINI_APP_URL;
if (!miniAppUrl) {
  console.error('TELEGRAM_MINI_APP_URL is not set');
  process.exit(1);
}

const apiBase = process.env.API_BASE_URL || 'http://localhost:3000';

const bot = new Bot(token);

// ─── /start command ───
bot.command('start', (ctx) => {
  const keyboard = new InlineKeyboard().webApp('Play', miniAppUrl);
  return ctx.reply('Welcome to the Casino! Tap the button below to open the app.', {
    reply_markup: keyboard,
  });
});

// ─── Channel callback handlers ───

// Approve deposit
bot.callbackQuery(/^approve:(.+)$/, async (ctx) => {
  const depositId = ctx.match[1];

  try {
    const res = await fetch(`${apiBase}/api/admin/deposit-requests/${depositId}/channel-approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': process.env.CHANNEL_BOT_SECRET || 'channel-bot-internal-secret',
      },
    });

    const data = await res.json() as any;

    if (res.ok) {
      await ctx.answerCallbackQuery('✅ Deposit approved and credited!');
      // Edit the message to show approved status
      if (ctx.callbackQuery.message) {
        const newText = ctx.callbackQuery.message.text + '\n\n✅ APPROVED by admin';
        await ctx.editMessageText(newText).catch(() => {});
      }
    } else {
      await ctx.answerCallbackQuery({ text: `❌ Error: ${data.message || 'Failed'}`, show_alert: true });
    }
  } catch (error) {
    await ctx.answerCallbackQuery({ text: '❌ Network error', show_alert: true });
  }
});

// Reject deposit
bot.callbackQuery(/^reject:(.+)$/, async (ctx) => {
  const depositId = ctx.match[1];

  try {
    const res = await fetch(`${apiBase}/api/admin/deposit-requests/${depositId}/channel-reject`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': process.env.CHANNEL_BOT_SECRET || 'channel-bot-internal-secret',
      },
    });

    if (res.ok) {
      await ctx.answerCallbackQuery('❌ Deposit rejected');
      if (ctx.callbackQuery.message) {
        const newText = ctx.callbackQuery.message.text + '\n\n❌ REJECTED by admin';
        await ctx.editMessageText(newText).catch(() => {});
      }
    } else {
      const data = await res.json() as any;
      await ctx.answerCallbackQuery({ text: `❌ Error: ${data.message || 'Failed'}`, show_alert: true });
    }
  } catch (error) {
    await ctx.answerCallbackQuery({ text: '❌ Network error', show_alert: true });
  }
});

// View deposit in dashboard
bot.callbackQuery(/^view:(.+)$/, async (ctx) => {
  const depositId = ctx.match[1];
  const keyboard = new InlineKeyboard().webApp('Open Dashboard', `${miniAppUrl}/admin/enhanced?deposit=${depositId}`);
  await ctx.reply('Open the admin dashboard to view details:', {
    reply_markup: keyboard,
  });
  await ctx.answerCallbackQuery();
});

// Answer any other callback queries
bot.on('callback_query:data', (ctx) => {
  return ctx.answerCallbackQuery();
});

console.log('Bot started');
bot.start();
