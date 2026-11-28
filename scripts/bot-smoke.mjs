import fs from 'node:fs';
import path from 'node:path';
import { parseEnvFile } from '../server/src/env.ts';

/**
 * Живая проверка связки «API ↔ внешний бот» без Telegram:
 * вход через /start login_<id>, доставка сообщения из outbox, нажатие кнопки.
 *
 * Запуск: node --import tsx scripts/bot-smoke.mjs [http://127.0.0.1:8787]
 * Сервисный ключ берётся из .env (BOT_SERVICE_KEY) или из окружения.
 */
const root = process.argv[2] ?? 'http://127.0.0.1:8787';
const base = `${root}/api/v1`;
const fileEnv = fs.existsSync(path.join(process.cwd(), '.env'))
  ? parseEnvFile(fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8'))
  : {};
const serviceKey = process.env.BOT_SERVICE_KEY ?? fileEnv.BOT_SERVICE_KEY ?? 'change-me';
const telegramId = String(800000 + Math.floor(Math.random() * 99999));

async function call(method, path, { body, key } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(key ? { 'x-service-key': key } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${data?.code}: ${data?.message}`);
  return data;
}

const step = (text) => console.log(`• ${text}`);

const forbidden = await fetch(`${base}/bot/outbox`).then((r) => r.status);
step(`без сервисного ключа /bot/outbox → ${forbidden}`);

const link = await call('POST', '/auth/link/request', { body: {} });
step(`создана ссылка входа, код ${link.code}`);

await call('POST', '/bot/update', {
  key: serviceKey,
  body: {
    update: {
      update_id: 1,
      message: { text: `/start login_${link.loginId}`, from: { id: Number(telegramId) }, chat: { id: Number(telegramId) } },
    },
  },
});
step('апдейт /start login_<id> передан в платформу');

const outbox = await call('GET', '/bot/outbox?limit=10', { key: serviceKey });
const prompt = outbox.messages[0];
if (!prompt) throw new Error('бот не получил сообщение подтверждения входа');
step(`outbox: «${prompt.text.split('\n')[0]}», кнопок: ${prompt.buttons[0].length}`);

await call('POST', '/bot/update', {
  key: serviceKey,
  body: {
    update: {
      update_id: 2,
      callback_query: { data: prompt.buttons[0][0].action, from: { id: Number(telegramId) } },
    },
  },
});
step('нажатие кнопки «Войти» обработано');

const poll = await call('POST', '/auth/link/poll', { body: { loginId: link.loginId } });
if (poll.status !== 'ok' || !poll.token) throw new Error('вход через бота не подтвердился');
step(`сессия выдана, пользователь ${poll.me.nickname}`);

await call('POST', `/bot/outbox/${prompt.id}/sent`, { key: serviceKey, body: {} });
const after = await call('GET', '/bot/outbox?limit=10', { key: serviceKey });
const repeated = after.messages.some((m) => m.id === prompt.id);
step(`повторная выдача доставленного сообщения: ${repeated ? 'ЕСТЬ (ошибка)' : 'нет'}`);

if (repeated) throw new Error('сообщение доставляется повторно');

console.log('OK — мост «платформа ↔ внешний бот» работает');