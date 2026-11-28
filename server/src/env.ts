import fs from 'node:fs';
import path from 'node:path';

/**
 * Простой разбор .env без зависимостей.
 * Поддерживает комментарии, пустые строки, кавычки и пробелы вокруг значения.
 */
export function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(separator + 1).trim();
    if (value.length >= 2) {
      const first = value[0];
      const last = value[value.length - 1];
      if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
        value = value.slice(1, -1);
      }
    }
    result[key] = value;
  }
  return result;
}

/**
 * Загружает .env, не перезаписывая уже заданные переменные окружения.
 * Возвращает список применённых ключей (значения не логируем).
 */
export function loadEnvFile(file = path.join(process.cwd(), '.env')): string[] {
  if (!fs.existsSync(file)) return [];
  const parsed = parseEnvFile(fs.readFileSync(file, 'utf8'));
  const applied: string[] = [];
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
      applied.push(key);
    }
  }
  return applied;
}
