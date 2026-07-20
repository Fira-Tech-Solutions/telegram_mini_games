import { createHmac, createHash } from 'crypto';

export interface TelegramInitData {
  query_id?: string;
  user?: {
    id: number;
    is_bot?: boolean;
    first_name: string;
    last_name?: string;
    username?: string;
    language_code?: string;
    is_premium?: boolean;
    photo_url?: string;
  };
  receiver?: {
    id: number;
    is_bot?: boolean;
    first_name: string;
    last_name?: string;
    username?: string;
    language_code?: string;
    is_premium?: boolean;
    photo_url?: string;
  };
  chat_type?: string;
  chat_instance?: string;
  start_param?: string;
  auth_date: number;
  hash: string;
}

const BOT_TOKEN_MISSING = 'TELEGRAM_BOT_TOKEN is not set';
const AUTH_DATE_EXPIRED = 'Auth date is older than 24 hours';
const INVALID_HASH = 'Invalid Telegram initData hash';

/**
 * Validate Telegram Mini App initData according to official docs:
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 *
 * Algorithm:
 * 1. Separate initData into key=value pairs, sort keys alphabetically
 * 2. Create data-check-string = "\n".join(sorted_pairs)
 * 3. Compute HMAC-SHA256 using bot_token as key, with key derived via HMAC-SHA256("WebAppData", bot_token)
 * 4. Compare computed hash with the hash from initData
 */
export function validateTelegramInitData(
  initDataRaw: string,
  botToken: string,
  maxAgeSeconds = 86400,
): { valid: true; data: TelegramInitData } | { valid: false; error: string } {
  if (!botToken) {
    return { valid: false, error: BOT_TOKEN_MISSING };
  }

  const params = new URLSearchParams(initDataRaw);
  const hash = params.get('hash');
  if (!hash) {
    return { valid: false, error: 'Missing hash in initData' };
  }

  // Remove hash from params for computation
  params.delete('hash');

  // Build data-check-string: sorted key=value pairs joined by \n
  const dataCheckEntries: string[] = [];
  params.forEach((value, key) => {
    dataCheckEntries.push(`${key}=${value}`);
  });
  dataCheckEntries.sort();
  const dataCheckString = dataCheckEntries.join('\n');

  // Compute secret key: HMAC-SHA256("WebAppData", bot_token)
  const secretKey = createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  // Compute hash: HMAC-SHA256(secret_key, data_check_string)
  const computedHash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (computedHash !== hash) {
    return { valid: false, error: INVALID_HASH };
  }

  // Check auth_date freshness
  const authDate = Number(params.get('auth_date'));
  if (isNaN(authDate)) {
    return { valid: false, error: 'Invalid auth_date' };
  }

  const now = Math.floor(Date.now() / 1000);
  if (now - authDate > maxAgeSeconds) {
    return { valid: false, error: AUTH_DATE_EXPIRED };
  }

  // Parse user data
  const userJson = params.get('user');
  let user: TelegramInitData['user'];
  if (userJson) {
    try {
      user = JSON.parse(userJson);
    } catch {
      return { valid: false, error: 'Invalid user JSON in initData' };
    }
  }

  return {
    valid: true,
    data: {
      user,
      auth_date: authDate,
      hash,
    },
  };
}
