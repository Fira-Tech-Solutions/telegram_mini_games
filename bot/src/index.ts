import * as dotenv from 'dotenv';
import * as path from 'path';
import { Bot, Context, InlineKeyboard } from 'grammy';

dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const token = process.env.BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('BOT_TOKEN (or TELEGRAM_BOT_TOKEN) is not set');
  process.exit(1);
}

const miniAppUrl = process.env.TELEGRAM_MINI_APP_URL || process.env.MINI_APP_URL || '';
if (!miniAppUrl) {
  console.warn('TELEGRAM_MINI_APP_URL is not set; /start will reply without WebApp button');
}

const apiBase = (process.env.API_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const internalSecret = process.env.CHANNEL_BOT_SECRET || 'channel-bot-internal-secret';
const adminGroupId = process.env.TELEGRAM_ADMIN_CHANNEL_ID || '';

const bot = new Bot(token);

bot.catch((err) => {
  console.error(`Bot error while handling update ${err.ctx.update.update_id}:`, err.error);
});

// ─── /start command ───
bot.command('start', (ctx) => {
  if (miniAppUrl) {
    const keyboard = new InlineKeyboard().webApp('Play', miniAppUrl);
    return ctx.reply('Welcome to the Casino! Tap the button below to open the app.', {
      reply_markup: keyboard,
    });
  }
  return ctx.reply('Welcome to the Casino!');
});

// ─── /chatid helper for setting up TELEGRAM_ADMIN_CHANNEL_ID ───
bot.command('chatid', (ctx) => {
  return ctx.reply(`Chat ID: \`${ctx.chat.id}\``, { parse_mode: 'Markdown' });
});

bot.on('my_chat_member', (ctx) => {
  console.log(`Bot membership updated in chat "${ctx.chat.title || ctx.chat.id}" (${ctx.chat.type}): id=${ctx.chat.id}`);
});

function getActorLabel(ctx: Context): string {
  const from = ctx.from;
  if (!from) return 'admin';
  return from.username ? `@${from.username}` : from.first_name;
}

async function appendResolutionStatus(ctx: Context, statusLine: string) {
  const msg = ctx.callbackQuery?.message;
  if (!msg) return;

  if ('caption' in msg && msg.caption !== undefined) {
    const updatedCaption = `${msg.caption}\n\n${statusLine}`.slice(0, 1024);
    await ctx.editMessageCaption({
      caption: updatedCaption,
      reply_markup: { inline_keyboard: [] },
    }).catch(() => {});
  } else if ('text' in msg && msg.text !== undefined) {
    await ctx.editMessageText(`${msg.text}\n\n${statusLine}`, {
      reply_markup: { inline_keyboard: [] },
    }).catch(() => {});
  }
}

async function handleAdminAction(
  ctx: Context,
  endpoint: string,
  answerText: string,
  statusLinePrefix: string,
) {
  if (adminGroupId && String(ctx.chat?.id || '') !== adminGroupId) {
    await ctx.answerCallbackQuery({ text: 'Unauthorized chat', show_alert: true });
    return;
  }

  try {
    const res = await fetch(`${apiBase}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': internalSecret,
      },
    });

    const data = (await res.json().catch(() => ({}))) as { message?: string };

    if (res.ok) {
      await ctx.answerCallbackQuery(answerText);
      await appendResolutionStatus(ctx, `${statusLinePrefix} by ${getActorLabel(ctx)}`);
    } else {
      await ctx.answerCallbackQuery({
        text: `❌ Error: ${data.message || 'Action failed'}`,
        show_alert: true,
      });
    }
  } catch {
    await ctx.answerCallbackQuery({ text: '❌ Network error reaching API', show_alert: true });
  }
}

// ─── Deposit callbacks ───
bot.callbackQuery(/^(?:dep_approve|approve):(.+)$/, (ctx) =>
  handleAdminAction(
    ctx,
    `/api/admin/deposit-requests/${ctx.match[1]}/channel-approve`,
    '✅ Deposit confirmed and credited!',
    '✅ DEPOSIT CONFIRMED',
  ),
);

bot.callbackQuery(/^(?:dep_reject|reject):(.+)$/, (ctx) =>
  handleAdminAction(
    ctx,
    `/api/admin/deposit-requests/${ctx.match[1]}/channel-reject`,
    '❌ Deposit rejected',
    '❌ DEPOSIT REJECTED',
  ),
);

// ─── Withdrawal callbacks ───
bot.callbackQuery(/^wth_approve:(.+)$/, (ctx) =>
  handleAdminAction(
    ctx,
    `/api/admin/withdrawals/${ctx.match[1]}/channel-approve`,
    '✅ Withdrawal marked as succeeded!',
    '✅ WITHDRAW SUCCEEDED',
  ),
);

bot.callbackQuery(/^wth_reject:(.+)$/, (ctx) =>
  handleAdminAction(
    ctx,
    `/api/admin/withdrawals/${ctx.match[1]}/channel-reject`,
    '❌ Withdrawal rejected',
    '❌ WITHDRAW REJECTED',
  ),
);

// Answer any other callback queries
bot.on('callback_query:data', (ctx) => {
  return ctx.answerCallbackQuery();
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, stopping bot polling...`);
  try {
    await bot.stop();
  } catch (err) {
    console.error('Error while stopping bot:', err);
  }
  process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

bot.start({
  onStart: (botInfo) => {
    console.log(`Bot @${botInfo.username} started (long-polling)`);
  },
});
