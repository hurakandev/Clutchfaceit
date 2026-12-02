import assert from 'node:assert/strict';
import test from 'node:test';
import { PrismaStore } from '../src/store/prisma-store';
import { emptyDb, type Db } from '../src/types';

/** Простейший in-memory двойник Prisma 8-клиента (db.orm.public.<Model>, transaction). */
function fakeClient() {
  const tables = new Map<string, Map<string, any>>();
  const writes = { upsert: 0, deleteMany: 0, transactions: 0 };

  const table = (name: string) => {
    if (!tables.has(name)) tables.set(name, new Map());
    return tables.get(name)!;
  };
  const pascal = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

  const models = [
    'user',
    'session',
    'loginLink',
    'queueEntry',
    'match',
    'botMessage',
    'friendRequest',
    'friendship',
    'directMessage',
    'karmaRating',
    'upload',
    'tournament',
    'tournamentEntry',
    'tournamentMatch',
    'sanction',
    'auditLogEntry',
  ];

  const makeOrm = (orm: any) => {
    for (const model of models) {
      const key = pascal(model);
      orm.public[key] = {
        all: async () => [...table(model).values()].map((row) => ({ ...row })),
        upsert: ({ create }: { create: any }) => {
          writes.upsert += 1;
          table(model).set(create.id, create);
          return { id: create.id };
        },
        whereUnique: ({ id }: { id: string }) => ({
          delete: async () => {
            writes.deleteMany += 1;
            table(model).delete(id);
            return { id };
          },
        }),
      };
    }
  };

  const client: any = {
    orm: { public: {} },
    transaction: async (fn: (tx: any) => Promise<void>) => {
      writes.transactions += 1;
      const tx = { orm: { public: {} } };
      makeOrm(tx.orm);
      await fn(tx);
    },
    close: async () => undefined,
    __tables: tables,
    __writes: writes,
  };
  makeOrm(client.orm);
  return client;
}

function row(overrides: Record<string, unknown>) {
  return {
    telegramId: null,
    username: null,
    cfProfileId: null,
    elo: 800,
    bestElo: 800,
    role: 'PLAYER',
    createdAt: 1n,
    lastSeenAt: 1n,
    isBot: false,
    stats: { '5v5': { played: 0, wins: 0, losses: 0 }, '1v1': { played: 0, wins: 0, losses: 0 } },
    cooldownUntil: 0n,
    acceptMisses: [],
    karma: { value: 0, count: 0, uniqueRaters: 0, category: 'NEW', low: false },
    ...overrides,
  };
}

test('PrismaStore: загрузка из строки и построчная синхронизация изменений', async () => {
  const client = fakeClient();
  client.__tables.set('user', new Map([['u1', row({ id: 'u1', nickname: 'existing', elo: 900 })]]));
  client.__tables.set('session', new Map([['s1', { id: 's1', tokenHash: 'hash', userId: 'u1', createdAt: 5n, expiresAt: 9n }]]));

  const store = new PrismaStore({
    url: 'postgres://clutch:clutch@127.0.0.1:5432/clutch',
    clientFactory: async () => client,
  });

  await store.init();
  assert.equal(store.driver, 'sql');
  assert.equal(store.data.users.length, 1);
  assert.equal(store.data.users[0].nickname, 'existing');
  assert.equal(store.data.users[0].elo, 900);
  assert.equal(store.data.sessions[0].expiresAt, 9, 'BigInt превращается в number');
  assert.equal(store.data.matches.length, 0);

  // Ничего не меняли — запись не выполняется.
  await store.sync();
  assert.equal(client.__writes.upsert, 0);
  assert.equal(client.__writes.transactions, 0);

  // Меняем игрока, добавляем матч и удаляем сессию.
  store.data.users[0].elo = 950;
  store.data.users[0].karma = { value: 4.6, count: 3, uniqueRaters: 3, category: 'EXCELLENT', low: false };
  (store.data as Db).matches.push({
    id: 'm1',
    mode: '5v5',
    phase: 'ACCEPTING',
    createdAt: 10,
    phaseStartedAt: 10,
    phaseEndsAt: 20,
    players: [],
    maps: ['Harbor'],
    bans: [],
    pickedMap: null,
    hostUserId: 'u1',
    hostAttempt: 0,
    roomCode: null,
    roomCodeHistory: [],
    submissions: [],
    outcome: null,
    chat: [],
    watchdogWarned: false,
    cancelReason: null,
    adminNote: null,
    parties: [],
    botPlan: null,
  });
  store.data.sessions = [];

  await store.sync();
  assert.equal(client.__writes.upsert, 2, 'обновлён игрок и вставлен матч');
  assert.equal(client.__writes.deleteMany, 1, 'сессия удалена');
  assert.equal(client.__tables.get('user')!.get('u1').elo, 950);
  assert.equal(client.__tables.get('match')!.get('m1').phase, 'ACCEPTING');
  assert.equal(client.__tables.get('session')!.has('s1'), false);
  assert.equal(client.__tables.get('match')!.get('m1').phaseEndsAt, 20n, 'число записано как BigInt');

  // Повторная синхронизация без изменений — снова ничего не пишем.
  const before = client.__writes.upsert;
  await store.sync();
  assert.equal(client.__writes.upsert, before);

  await store.close();
});

test('PrismaStore: touch() откладывает синхронизацию, flush() применяет сразу', async () => {
  const client = fakeClient();
  const store = new PrismaStore({
    url: 'mysql://clutch:clutch@127.0.0.1:3306/clutch',
    clientFactory: async () => client,
    debounceMs: 5,
  });
  await store.init();
  store.data.friendRequests.push({
    id: 'fr1',
    fromUserId: 'a',
    toUserId: 'b',
    status: 'PENDING',
    createdAt: 1,
    decidedAt: null,
  });
  store.touch();
  await store.flush();
  assert.equal(client.__tables.get('friendRequest')!.get('fr1').status, 'PENDING');
  await store.close();
});

test('emptyDb содержит все коллекции схемы', () => {
  const db = emptyDb();
  const expected = [
    'users',
    'sessions',
    'loginLinks',
    'queue',
    'matches',
    'outbox',
    'friendRequests',
    'friendships',
    'directMessages',
    'karmaRatings',
    'uploads',
    'tournaments',
    'tournamentEntries',
    'tournamentMatches',
    'sanctions',
    'auditLog',
  ];
  for (const key of expected) {
    assert.ok(Array.isArray((db as unknown as Record<string, unknown>)[key]), `${key} должен быть массивом`);
  }
});
