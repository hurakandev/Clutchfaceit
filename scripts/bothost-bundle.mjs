/**
 * Сборка комплекта бота для BotHost: ZIP, где server.py и main.py лежат в корне приложения.
 *
 * Запуск: npm run bot:bundle
 * Итог:   build/bothost/clutchgg-bot.zip (папка build не пересекается с dist от Vite)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const botDir = path.join(root, 'bot');
const outDir = path.join(root, 'build', 'bothost');
const stageDir = path.join(outDir, 'clutchgg-bot');
const zipPath = path.join(outDir, 'clutchgg-bot.zip');

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function required(file) {
  if (!fs.existsSync(file)) throw new Error(`Не найден файл: ${file}`);
  return file;
}

const ENV_EXAMPLE = `# Переменные для панели BotHost (Application → Environment).
# Секреты держите только в панели хостинга, не в ZIP.

# 1) Обязательно: токен от @BotFather
TELEGRAM_BOT_TOKEN=

# 2) Платформа (если бот должен работать как транспорт сайта)
#    Публичный HTTPS-адрес API, например https://api.clutch.gg
BACKEND_INTERNAL_URL=
#    Тот же ключ, что BOT_SERVICE_KEY на стороне API
BOT_SERVICE_KEY=
#    Ссылка на мини-приложение для кнопок бота (обязательно HTTPS!)
BOT_WEBAPP_URL=https://clutch.gg

# 3) Необязательно
BOT_NAME=CLUTCH.GG
SUPPORT_URL=https://clutch.gg/support
LOG_LEVEL=INFO
# Порт обычно задаёт сама платформа (SERVER_PORT/PORT)
`;

const README = `# CLUTCH.GG — Telegram bot для BotHost

ZIP самодостаточный: точка входа лежит в корне, отдельный backend и база не требуются.
Платформа по умолчанию запускает \`python server.py\` — этот файл в архиве, \`main.py\` тоже есть.

В комплекте уже лежит \`.env\` с токеном бота @clutchggcfbot — если BotHost подхватывает
.env автоматически, бот заработает сразу после установки зависимостей.

## Установка

1. BotHost → **Application** → Python 3.11+.
2. Загрузите ZIP и распакуйте в корень приложения (\`server.py\` и \`main.py\` должны оказаться в корне).
3. Команда установки зависимостей:
   \`\`\`bash
   pip install -r requirements.txt
   \`\`\`
4. Команда запуска (значение по умолчанию у BotHost — уже подходит):
   \`\`\`bash
   python server.py
   \`\`\`
   Допустимо и \`python main.py\` — поведение одинаковое. Если в панели осталось
   \`python server.py\`, ничего менять не нужно.
5. Переменные окружения (Application → Environment):

| Переменная | Обязательно | Назначение |
| --- | --- | --- |
| \`TELEGRAM_BOT_TOKEN\` | да | токен от @BotFather |
| \`BACKEND_INTERNAL_URL\` | для режима платформы | публичный HTTPS-адрес API |
| \`BOT_SERVICE_KEY\` | для режима платформы | ключ внутреннего API (как на стороне API) |
| \`BOT_WEBAPP_URL\` | для Mini App | HTTPS-ссылка на приложение |
| \`BOT_NAME\`, \`SUPPORT_URL\`, \`LOG_LEVEL\` | нет | тексты и логирование |

Порт задаёт платформа (\`SERVER_PORT\` / \`PORT\`), вручную выставлять не нужно.

## Проверка

- в логах: \`Authenticated Telegram bot: @clutchggcfbot\`;
- затем \`Telegram polling started\`;
- HTTP-проверки: \`/\` и \`/healthz\`.

## Режимы

* **Standalone** (сейчас, пока API не развёрнут — \`BACKEND_INTERNAL_URL\` не задан):
  бот отвечает сам — \`/app\`, \`/start\`, \`/help\`, \`/contact\`. Команда \`/app\` присылает
  кнопку запуска Mini App (нужен заданный \`BOT_WEBAPP_URL\`, обязательно HTTPS).
* **Режим платформы** (когда появится API — задайте \`BACKEND_INTERNAL_URL\`): апдейты
  Telegram уходят в API (\`POST /api/v1/bot/update\`), исходящие сообщения забираются из
  \`GET /api/v1/bot/outbox\`. Так работают приглашения матчей, veto, коды комнат, результаты,
  друзья и личные сообщения.

## Важно

- Один токен — один процесс: не запускайте вторую копию и не держите webhook.
  При старте бот сам снимает webhook и переключается на long polling.
- На стороне API (когда появится) должен быть выставлен \`BOT_TRANSPORT=python\` — иначе
  встроенный polling API и бот будут конфликтовать за \`getUpdates\`.
`;

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

copy(required(path.join(botDir, 'main.py')), path.join(stageDir, 'main.py'));
copy(required(path.join(botDir, 'server.py')), path.join(stageDir, 'server.py'));
copy(required(path.join(botDir, 'requirements.txt')), path.join(stageDir, 'requirements.txt'));
fs.writeFileSync(path.join(stageDir, 'Procfile'), 'web: python server.py\n', 'utf8');
fs.writeFileSync(path.join(stageDir, '.env.example'), ENV_EXAMPLE, 'utf8');

// Готовый .env для быстрого старта (BotHost подхватывает .env, если включено).
// Токен НЕ храним в ZIP: его задают в панели BotHost (Application → Environment).
const ENV_FILE = `# CLUTCH.GG bot on BotHost — standalone (без API)
# Токен задайте в панели BotHost: Application → Environment → TELEGRAM_BOT_TOKEN
TELEGRAM_BOT_TOKEN=
BOT_NAME=CLUTCH.GG
SUPPORT_URL=https://clutch.gg/support
LOG_LEVEL=INFO
# Mini App откроется, только когда задан HTTPS-адрес фронтенда:
# BOT_WEBAPP_URL=https://ваш-домен
`;
fs.writeFileSync(path.join(stageDir, '.env'), ENV_FILE, 'utf8');
fs.writeFileSync(path.join(stageDir, 'README.md'), README, 'utf8');

function zipWithPowerShell() {
  const script = `Compress-Archive -Path '${stageDir}\\*' -DestinationPath '${zipPath}' -Force`;
  execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: 'inherit' });
}

function zipWithBinary() {
  execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: stageDir, stdio: 'inherit' });
}

let zipped = false;
try {
  if (process.platform === 'win32') zipWithPowerShell();
  else zipWithBinary();
  zipped = true;
} catch (error) {
  console.warn(`Не удалось создать ZIP автоматически: ${String(error)}`);
}

console.log('Комплект BotHost собран:');
for (const file of fs.readdirSync(stageDir)) {
  const stats = fs.statSync(path.join(stageDir, file));
  console.log(`  ${file} (${stats.size} байт)`);
}
console.log(zipped ? `ZIP: ${zipPath}` : `Папка для ручной упаковки: ${stageDir}`);
