/**
 * Диагностика Telegram-бота без вывода секретов.
 * Запуск: npm run bot:check          — getMe и состояние webhook
 *          npm run bot:check -- --updates  — плюс очередь апдейтов
 *
 * Внимание: getUpdates конфликтует с работающим long polling, поэтому очередь
 * проверяем только когда бот остановлен.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseEnvFile } from '../server/src/env.ts';

const root = process.cwd();
const fileEnv = fs.existsSync(path.join(root, '.env'))
  ? parseEnvFile(fs.readFileSync(path.join(root, '.env'), 'utf8'))
  : {};
const env = { ...fileEnv, ...process.env };
const token = env.TELEGRAM_BOT_TOKEN ?? '';
const withUpdates = process.argv.includes('--updates');

if (!token) {
  console.log('TELEGRAM_BOT_TOKEN не задан в .env');
  process.exit(1);
}

async function api(method, payload = {}) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`${method}: ${body.description ?? 'ошибка Telegram API'}`);
  return body.result;
}

const me = await api('getMe');
console.log(`бот: @${me.username} (id ${me.id}, ${me.first_name ?? '—'})`);
console.log(`транспорт API: ${env.BOT_TRANSPORT ?? 'node'} · сервисный ключ: ${env.BOT_SERVICE_KEY ? 'задан' : 'нет'}`);
console.log(`backend: ${env.BACKEND_INTERNAL_URL ?? '—'}`);

const webhook = await api('getWebhookInfo');
console.log(`webhook: ${webhook.url ? webhook.url : 'не установлен (long polling)'}`);

if (withUpdates) {
  const updates = await api('getUpdates', { timeout: 0, limit: 5, allowed_updates: ['message', 'callback_query'] });
  console.log(`апдейтов в очереди: ${updates.length}`);
  for (const update of updates) {
    const kind = update.callback_query ? 'callback_query' : update.message?.text ? 'message' : 'другое';
    console.log(`  update ${update.update_id}: ${kind}`);
  }
  if (!updates.length) console.log('Напишите боту /start в Telegram и повторите проверку.');
}
