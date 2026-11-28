import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp, type AppHandle } from '../src/app';

const SERVICE_KEY = 'test-service-key';

async function harness() {
  const previous = process.env.BOT_SERVICE_KEY;
  process.env.BOT_SERVICE_KEY = SERVICE_KEY;
  const app = createApp({
    dataFile: null,
    ticker: false,
    adminKey: 'test-admin',
    now: () => Date.now(),
  });
  const port = await app.listen(0);
  const base = `http://127.0.0.1:${port}/api/v1`;

  async function req(method: string, path: string, body?: unknown, serviceKey?: string) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(serviceKey ? { 'x-service-key': serviceKey } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null };
  }

  return {
    app: app as AppHandle,
    port,
    req,
    async stop() {
      await app.close();
      if (previous === undefined) delete process.env.BOT_SERVICE_KEY;
      else process.env.BOT_SERVICE_KEY = previous;
    },
  };
}

test('Мост бота: сервисный ключ, /start login_<id>, кнопка входа и доставка из outbox', async () => {
  const h = await harness();

  // Без сервисного ключа внутренний API закрыт.
  const forbidden = await h.req('GET', '/bot/outbox');
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.data.code, 'BOT_FORBIDDEN');
  assert.equal((await h.req('GET', '/bot/outbox', undefined, 'nope')).status, 403);
  assert.equal((await h.req('POST', '/bot/update', { update: {} }, SERVICE_KEY)).status, 200);

  // Ссылка входа → команда /start login_<id> приходит от Telegram-пользователя.
  const link = await h.req('POST', '/auth/link/request', {});
  const loginId: string = link.data.loginId;

  const update = await h.req(
    'POST',
    '/bot/update',
    {
      update: {
        update_id: 1,
        message: { text: `/start login_${loginId}`, from: { id: 777001 }, chat: { id: 777001 } },
      },
    },
    SERVICE_KEY,
  );
  assert.equal(update.status, 200, JSON.stringify(update.data));

  const outbox = await h.req('GET', '/bot/outbox', undefined, SERVICE_KEY);
  assert.equal(outbox.data.messages.length, 1, 'боту нужно доставить запрос на подтверждение входа');
  const message = outbox.data.messages[0];
  assert.equal(message.telegramId, '777001');
  assert.equal(message.buttons[0].length, 2, 'кнопки «Войти» и «Отмена»');
  assert.match(message.text, new RegExp(link.data.code));

  // Внешний бот шлёт готовое действие кнопки (callback_data = action).
  const approveAction: string = message.buttons[0][0].action;
  assert.equal(approveAction, `login:approve:${loginId}`);
  const callback = await h.req(
    'POST',
    '/bot/update',
    { update: { update_id: 2, callback_query: { data: approveAction, from: { id: 777001 } } } },
    SERVICE_KEY,
  );
  assert.equal(callback.status, 200);

  const poll = await h.req('POST', '/auth/link/poll', { loginId });
  assert.equal(poll.data.status, 'ok', 'подтверждение из бота выпускает сессию');
  assert.ok(poll.data.token);
  const token: string = poll.data.token;

  // Доставленное сообщение помечается и повторно не выдаётся
  // (в очереди остаётся только новое подтверждение входа).
  assert.equal((await h.req('POST', `/bot/outbox/${message.id}/sent`, {}, SERVICE_KEY)).status, 200);
  const after = await h.req('GET', '/bot/outbox', undefined, SERVICE_KEY);
  assert.equal(
    after.data.messages.some((m: { id: string }) => m.id === message.id),
    false,
    'доставленное сообщение не повторяется',
  );
  assert.match(after.data.messages[0].text, /Вход подтверждён/);

  // Сессия, полученная через бота, должна работать.
  const me = await fetch(`http://127.0.0.1:${h.port}/api/v1/me`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(me.status, 200, 'токен из бота даёт доступ к профилю');
  const anonymous = await h.req('GET', '/me');
  assert.equal(anonymous.status, 401, 'без токена /me недоступен');

  await h.stop();
});

test('Мост бота: встроенный транспорт (messageId|index) и внешний (готовое действие)', async () => {
  const h = await harness();
  const link = await h.req('POST', '/auth/link/request', {});
  await h.req(
    'POST',
    '/bot/update',
    {
      update: {
        update_id: 1,
        message: { text: `/start login_${link.data.loginId}`, from: { id: 555111 }, chat: { id: 555111 } },
      },
    },
    SERVICE_KEY,
  );
  const prompt = (await h.req('GET', '/bot/outbox', undefined, SERVICE_KEY)).data.messages[0];

  // Вариант встроенного транспорта Node: messageId|index.
  const press = await h.req(
    'POST',
    '/bot/update',
    { update: { update_id: 2, callback_query: { data: `${prompt.id}|1`, from: { id: 555111 } } } },
    SERVICE_KEY,
  );
  assert.equal(press.status, 200);
  const poll = await h.req('POST', '/auth/link/poll', { loginId: link.data.loginId });
  assert.equal(poll.status, 404, 'кнопка «Отмена» аннулирует ссылку входа');
  assert.equal(poll.data.code, 'LOGIN_NOT_FOUND');

  // Неизвестный Telegram-пользователь игнорируется без ошибок.
  const unknown = await h.req(
    'POST',
    '/bot/update',
    { update: { update_id: 3, callback_query: { data: 'accept:m1', from: { id: 1 } } } },
    SERVICE_KEY,
  );
  assert.equal(unknown.status, 200);

  await h.stop();
});
