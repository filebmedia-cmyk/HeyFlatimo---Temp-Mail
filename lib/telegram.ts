/**
 * Telegram Bot API Helper for HeyFlatimo Temp Mail
 * Features:
 * - HTML message formatting (Bold Title + <blockquote>Quote</blockquote> content)
 * - Interactive Inline Keyboard buttons
 * - Webhook registration & Bot verification
 */

export interface InlineKeyboardButton {
  text: string;
  url?: string;
  callback_data?: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

const TELEGRAM_API_BASE = 'https://api.telegram.org/bot';

/**
 * Validates bot token format (e.g. 123456789:ABCdefGHIjklMNOpqrsTUVwxyz)
 */
export function isValidBotToken(token: string): boolean {
  if (!token) return false;
  return /^\d{8,12}:[a-zA-Z0-9_-]{35,}$/.test(token.trim());
}

/**
 * Escapes HTML characters for safe rendering in Telegram HTML parse_mode
 */
export function escapeTelegramHtml(text: string): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Formats a message with Bold Title and Quote content (strictly NO EMOJIS)
 */
export function formatTelegramMessage(
  title: string,
  content: string,
  meta?: { email?: string; sender?: string; time?: string; extra?: string }
): string {
  let message = `<b>${title}</b>\n\n`;

  if (meta) {
    if (meta.email) {
      message += `<b>Email:</b> <code>${escapeTelegramHtml(meta.email)}</code>\n`;
    }
    if (meta.sender) {
      message += `<b>Pengirim:</b> ${escapeTelegramHtml(meta.sender)}\n`;
    }
    if (meta.time) {
      message += `<b>Waktu:</b> ${escapeTelegramHtml(meta.time)}\n`;
    }
    if (meta.extra) {
      message += `${meta.extra}\n`;
    }
    message += '\n';
  }

  // Isi Judul / Konten dalam blockquote (quote styling di Telegram)
  message += `<blockquote>${content}</blockquote>`;

  return message;
}

/**
 * Send a message via Telegram Bot API
 */
export async function sendTelegramMessage(
  botToken: string,
  chatId: number | string,
  text: string,
  options: {
    parse_mode?: 'HTML' | 'MarkdownV2' | 'Markdown';
    reply_markup?: InlineKeyboardMarkup;
    disable_web_page_preview?: boolean;
  } = {}
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const cleanToken = botToken.trim();
    if (!cleanToken) return { success: false, error: 'Bot token is empty' };

    const url = `${TELEGRAM_API_BASE}${cleanToken}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: options.parse_mode || 'HTML',
        reply_markup: options.reply_markup,
        disable_web_page_preview: options.disable_web_page_preview ?? true,
      }),
    });

    const data = await res.json();
    if (!data.ok) {
      // If HTML parse mode failed, try sending plain text stripped of HTML tags
      if (options.parse_mode === 'HTML' || !options.parse_mode) {
        const plainText = text.replace(/<[^>]+>/g, '');
        const retryRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: plainText,
            reply_markup: options.reply_markup,
            disable_web_page_preview: options.disable_web_page_preview ?? true,
          }),
        });
        const retryData = await retryRes.json();
        if (retryData.ok) {
          return { success: true, data: retryData };
        }
      }
      return { success: false, error: data.description || 'Telegram API error', data };
    }
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Connection error to Telegram' };
  }
}

/**
 * Edit an existing message text in Telegram (keeps chat clean and prevents spam)
 */
export async function editTelegramMessageText(
  botToken: string,
  chatId: number | string,
  messageId: number,
  text: string,
  options: {
    parse_mode?: 'HTML' | 'MarkdownV2' | 'Markdown';
    reply_markup?: InlineKeyboardMarkup;
    disable_web_page_preview?: boolean;
  } = {}
): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const cleanToken = botToken.trim();
    if (!cleanToken) return { success: false, error: 'Bot token is empty' };

    const url = `${TELEGRAM_API_BASE}${cleanToken}/editMessageText`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: options.parse_mode || 'HTML',
        reply_markup: options.reply_markup,
        disable_web_page_preview: options.disable_web_page_preview ?? true,
      }),
    });

    const data = await res.json();
    if (!data.ok) {
      if (data.description && data.description.includes('message is not modified')) {
        return { success: true, data };
      }
      // Fallback: If HTML parse mode failed, retry with stripped plain text
      if (options.parse_mode === 'HTML' || !options.parse_mode) {
        const plainText = text.replace(/<[^>]+>/g, '');
        const retryRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            message_id: messageId,
            text: plainText,
            reply_markup: options.reply_markup,
            disable_web_page_preview: options.disable_web_page_preview ?? true,
          }),
        });
        const retryData = await retryRes.json();
        if (retryData.ok || (retryData.description && retryData.description.includes('message is not modified'))) {
          return { success: true, data: retryData };
        }
      }
      return { success: false, error: data.description || 'Telegram API error', data };
    }
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err.message || 'Connection error to Telegram' };
  }
}

/**
 * Answer callback query from inline buttons
 */
export async function answerTelegramCallbackQuery(
  botToken: string,
  callbackQueryId: string,
  text?: string,
  showAlert: boolean = false
): Promise<boolean> {
  try {
    const cleanToken = botToken.trim();
    if (!cleanToken) return false;

    const url = `${TELEGRAM_API_BASE}${cleanToken}/answerCallbackQuery`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text,
        show_alert: showAlert,
      }),
    });

    const data = await res.json();
    return Boolean(data.ok);
  } catch (err) {
    console.error('Error answering callback query:', err);
    return false;
  }
}

/**
 * Get Bot Info (getMe) to verify bot token
 */
export async function getTelegramBotInfo(botToken: string): Promise<{ success: boolean; bot?: any; error?: string }> {
  try {
    const cleanToken = botToken.trim();
    if (!cleanToken) return { success: false, error: 'Bot token is empty' };

    const url = `${TELEGRAM_API_BASE}${cleanToken}/getMe`;
    const res = await fetch(url);
    const data = await res.json();

    if (!data.ok) {
      return { success: false, error: data.description || 'Invalid token' };
    }
    return { success: true, bot: data.result };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch bot info' };
  }
}

/**
 * Get Webhook Info from Telegram API to inspect current status
 */
export async function getTelegramWebhookInfo(
  botToken: string
): Promise<{ success: boolean; webhook?: any; error?: string }> {
  try {
    const cleanToken = botToken.trim();
    if (!cleanToken) return { success: false, error: 'Bot token is empty' };

    const url = `${TELEGRAM_API_BASE}${cleanToken}/getWebhookInfo`;
    const res = await fetch(url);
    const data = await res.json();

    if (!data.ok) {
      return { success: false, error: data.description || 'Failed to get webhook info' };
    }
    return { success: true, webhook: data.result };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch webhook info' };
  }
}

/**
 * Register Webhook URL with Telegram Bot API
 */
export async function setTelegramWebhook(
  botToken: string,
  webhookUrl: string
): Promise<{ success: boolean; error?: string; description?: string }> {
  try {
    const cleanToken = botToken.trim();
    if (!cleanToken) return { success: false, error: 'Bot token is empty' };

    const cleanWebhookUrl = webhookUrl.trim();
    if (!cleanWebhookUrl) return { success: false, error: 'Webhook URL cannot be empty' };

    const url = `${TELEGRAM_API_BASE}${cleanToken}/setWebhook`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: cleanWebhookUrl,
        allowed_updates: ['message', 'callback_query'],
        drop_pending_updates: false,
      }),
    });

    const data = await res.json();
    if (!data.ok) {
      return { success: false, error: data.description || 'Failed to set webhook' };
    }
    return { success: true, description: data.description };
  } catch (err: any) {
    return { success: false, error: err.message || 'Connection error while setting webhook' };
  }
}

/**
 * Remove Webhook from Telegram Bot API
 */
export async function deleteTelegramWebhook(botToken: string): Promise<{ success: boolean; error?: string }> {
  try {
    const cleanToken = botToken.trim();
    if (!cleanToken) return { success: false, error: 'Bot token is empty' };

    const url = `${TELEGRAM_API_BASE}${cleanToken}/deleteWebhook`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drop_pending_updates: true }),
    });

    const data = await res.json();
    if (!data.ok) {
      return { success: false, error: data.description || 'Failed to delete webhook' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Connection error while deleting webhook' };
  }
}

const telegramAlertCooldownMap = new Map<string, number>();

/**
 * Send automated security/system alert to Admin Telegram Chat ID (safely skips if adminId is empty).
 */
export async function sendTelegramAdminAlert(
  category: 'login_lock' | 'db_high' | 'test_alert',
  title: string,
  detailLines: string[],
  options: { force?: boolean; cooldownMs?: number } = {}
): Promise<{ sent: boolean; skipped?: boolean; reason?: string; error?: string }> {
  try {
    const { getTelegramSettings } = await import('@/lib/settings');
    const tg = await getTelegramSettings();

    if (!tg.botToken || !tg.botToken.trim()) {
      return { sent: false, skipped: true, reason: 'bot_token_empty' };
    }
    if (!tg.adminId || !tg.adminId.trim()) {
      return { sent: false, skipped: true, reason: 'admin_id_empty' };
    }

    if (!options.force) {
      if (category === 'login_lock' && tg.alertOnLoginLock === false) {
        return { sent: false, skipped: true, reason: 'alert_disabled' };
      }
      if (category === 'db_high' && tg.alertOnDbHigh === false) {
        return { sent: false, skipped: true, reason: 'alert_disabled' };
      }
    }

    const cooldownMs = options.cooldownMs ?? (category === 'db_high' ? 60 * 60 * 1000 : 2 * 60 * 1000);
    const now = Date.now();
    if (!options.force && cooldownMs > 0) {
      const lastSentAt = telegramAlertCooldownMap.get(category) || 0;
      if (now - lastSentAt < cooldownMs) {
        return { sent: false, skipped: true, reason: 'cooldown' };
      }
    }

    const safeBody = detailLines.map((line) => escapeTelegramHtml(line)).join('\n');
    const wibNow = new Date().toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const text = formatTelegramMessage(title, safeBody, { time: `${wibNow} WIB` });

    const res = await sendTelegramMessage(tg.botToken.trim(), tg.adminId.trim(), text, {
      parse_mode: 'HTML',
    });

    if (res.success) {
      telegramAlertCooldownMap.set(category, now);
      return { sent: true };
    }
    return { sent: false, error: res.error || 'Gagal mengirim notifikasi alert Telegram' };
  } catch (err: any) {
    return { sent: false, error: err?.message || 'Error internal alert Telegram' };
  }
}
