import { createApp } from './app';
import { loadEnvFile } from './env';

// .env подхватывается до чтения конфигурации; уже заданные переменные не перезаписываются.
const applied = loadEnvFile();

const port = Number(process.env.PORT ?? 8787);
const app = createApp();

app
  .listen(port)
  .then((actual) => {
    const bot =
      app.config.botTransport === 'python'
        ? 'внешний (bot/main.py), встроенный polling выключен'
        : app.config.botToken
          ? 'включён (long polling)'
          : 'выключен (только outbox)';
    console.log(`CLUTCH.GG API: http://localhost:${actual}/api/v1`);
    console.log(`Telegram bot: ${bot}`);
    console.log(`Хранилище: ${app.config.driver} · dev-режим: ${app.config.devMode ? 'да' : 'нет'}`);
    if (applied.length) console.log(`.env: подхвачено переменных — ${applied.length}`);
  })
  .catch((error) => {
    console.error('Не удалось запустить API:', error);
    process.exit(1);
  });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}
