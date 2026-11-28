import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadEnvFile, parseEnvFile } from '../src/env';

test('.env: разбор строк, кавычек и комментариев', () => {
  const parsed = parseEnvFile(
    [
      '# комментарий',
      '',
      'PORT=8787',
      '  DB_DRIVER = mysql  ',
      'DATABASE_URL="mysql://clutch:clutch@127.0.0.1:3306/clutch"',
      "SUPPORT_URL='https://clutch.gg/support'",
      'EMPTY=',
      'INVALID KEY=value',
      'no_equals_line',
    ].join('\r\n'),
  );
  assert.equal(parsed.PORT, '8787');
  assert.equal(parsed.DB_DRIVER, 'mysql');
  assert.equal(parsed.DATABASE_URL, 'mysql://clutch:clutch@127.0.0.1:3306/clutch');
  assert.equal(parsed.SUPPORT_URL, 'https://clutch.gg/support');
  assert.equal(parsed.EMPTY, '');
  assert.equal(parsed['INVALID KEY'], undefined);
  assert.equal(parsed.no_equals_line, undefined);
});

test('.env: загрузка не перезаписывает уже заданные переменные', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clutch-env-'));
  const file = path.join(dir, '.env');
  fs.writeFileSync(file, ['CLUTCH_TEST_NEW=from-file', 'CLUTCH_TEST_EXISTING=from-file'].join('\n'));

  const previous = process.env.CLUTCH_TEST_EXISTING;
  process.env.CLUTCH_TEST_EXISTING = 'from-process';
  delete process.env.CLUTCH_TEST_NEW;

  const applied = loadEnvFile(file);
  assert.deepEqual(applied, ['CLUTCH_TEST_NEW']);
  assert.equal(process.env.CLUTCH_TEST_NEW, 'from-file');
  assert.equal(process.env.CLUTCH_TEST_EXISTING, 'from-process', 'окружение приоритетнее файла');

  delete process.env.CLUTCH_TEST_NEW;
  if (previous === undefined) delete process.env.CLUTCH_TEST_EXISTING;
  else process.env.CLUTCH_TEST_EXISTING = previous;
  fs.rmSync(dir, { recursive: true, force: true });
});

test('.env: отсутствие файла не ломает запуск', () => {
  const applied = loadEnvFile(path.join(os.tmpdir(), 'clutch-missing-env-file', '.env'));
  assert.deepEqual(applied, []);
});