import { spawn, spawnSync } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npm = isWindows ? 'npm.cmd' : 'npm';

function hasCommand(command, args = ['--version']) {
  const result = spawnSync(command, args, { stdio: 'ignore', shell: true });
  return !result.error && result.status === 0;
}

function detectPython() {
  for (const candidate of ['python', 'python3', 'py']) {
    if (hasCommand(candidate)) return candidate;
  }
  return null;
}

const env = { ...process.env };
const python = detectPython();
const token = (env.TELEGRAM_BOT_TOKEN ?? '').trim();
const botEnabled = Boolean(token) && Boolean(python) && env.BOT !== '0';

const children = [];
function start(name, command, args, extraEnv = {}) {
  const child = spawn(command, args, { stdio: 'inherit', shell: true, env: { ...env, ...extraEnv } });
  child.on('exit', (code) => {
    console.log(`[${name}] остановлен (код ${code ?? 0})`);
    shutdown(code ?? 0);
  });
  children.push(child);
  return child;
}

let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  process.exit(code);
}

console.log('CLUTCH.GG — запуск окружения');
console.log(`  API      : http://localhost:${env.PORT ?? 8787}`);
console.log(`  Web      : http://localhost:5173`);
if (botEnabled) {
  console.log(`  Telegram : внешний бот (${python} bot/main.py), транспорт python`);
} else if (token && !python) {
  console.log('  Telegram : Python не найден — встроенный long polling Node-сервера');
} else if (!token) {
  console.log('  Telegram : токен не задан — сообщения бота доступны в «Консоли бота»');
}
console.log('');

start('api', npm, ['run', 'dev:api'], botEnabled ? { BOT_TRANSPORT: 'python', BOT_POLLING: '0' } : {});
start('web', npm, ['run', 'dev']);

if (botEnabled) {
  start('bot', python, ['bot/main.py'], {
    BACKEND_INTERNAL_URL: env.BACKEND_INTERNAL_URL ?? `http://127.0.0.1:${env.PORT ?? 8787}`,
    BOT_PORT: env.BOT_PORT ?? '8000',
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => shutdown(0));
}
