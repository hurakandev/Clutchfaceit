import { createRequire } from 'node:module';
import pg from 'pg';
import { emptyDb, type Db } from '../types';
import type { Persistence } from './persistence';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from '../../../src/prisma/contract.d';
import contractJson from '../../../src/prisma/contract.json' with { type: 'json' };

const require = createRequire(import.meta.url);

/** Проверка: доступен ли Prisma 8 runtime (PostgreSQL). */
export function prismaAvailable(): boolean {
  try {
    require.resolve('@prisma/orm-postgres');
    return true;
  } catch {
    return false;
  }
}

type Row = Record<string, unknown>;

interface CollectionSpec {
  key: keyof Db;
  model: string;
  toRow: (entity: any) => Row;
  fromRow: (row: any) => any;
}

const big = (value: number | null | undefined): bigint | null =>
  value === null || value === undefined ? null : BigInt(Math.trunc(value));
const num = (value: bigint | number | null | undefined): number =>
  value === null || value === undefined ? 0 : Number(value);
const numOrNull = (value: bigint | number | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

/** BigInt не сериализуется в JSON — приводим к строке для стабильного сравнения. */
const serialize = (value: unknown): string =>
  JSON.stringify(value, (_key, item) => (typeof item === 'bigint' ? item.toString() : item));

export const COLLECTIONS: CollectionSpec[] = [
  {
    key: 'users',
    model: 'user',
    toRow: (u) => ({
      id: u.id,
      telegramId: u.telegramId,
      nickname: u.nickname,
      username: u.username,
      cfProfileId: u.cfProfileId,
      elo: u.elo,
      bestElo: u.bestElo,
      role: u.role,
      createdAt: big(u.createdAt),
      lastSeenAt: big(u.lastSeenAt),
      isBot: u.isBot,
      stats: u.stats,
      cooldownUntil: big(u.cooldownUntil),
      acceptMisses: u.acceptMisses,
      karma: u.karma,
      settings: u.settings ?? null,
      items: u.items ?? [],
      avatarUploadId: u.avatarUploadId ?? null,
      bannerUploadId: u.bannerUploadId ?? null,
      bio: u.bio ?? null,
      nicknameChanges: u.nicknameChanges ?? 0,
    }),
    fromRow: (r) => ({
      id: r.id,
      telegramId: r.telegramId,
      nickname: r.nickname,
      username: r.username,
      cfProfileId: r.cfProfileId,
      elo: r.elo,
      bestElo: r.bestElo,
      role: r.role,
      createdAt: num(r.createdAt),
      lastSeenAt: num(r.lastSeenAt),
      isBot: r.isBot,
      stats: r.stats,
      cooldownUntil: num(r.cooldownUntil),
      acceptMisses: r.acceptMisses ?? [],
      karma: r.karma,
      settings: r.settings ?? undefined,
      items: r.items ?? [],
      avatarUploadId: r.avatarUploadId ?? undefined,
      bannerUploadId: r.bannerUploadId ?? undefined,
      bio: r.bio ?? undefined,
      nicknameChanges: num(r.nicknameChanges),
    }),
  },
  {
    key: 'sessions',
    model: 'session',
    toRow: (s) => ({
      id: s.id,
      tokenHash: s.tokenHash,
      userId: s.userId,
      createdAt: big(s.createdAt),
      expiresAt: big(s.expiresAt),
    }),
    fromRow: (r) => ({
      id: r.id,
      tokenHash: r.tokenHash,
      userId: r.userId,
      createdAt: num(r.createdAt),
      expiresAt: num(r.expiresAt),
    }),
  },
  {
    key: 'loginLinks',
    model: 'loginLink',
    toRow: (l) => ({
      id: l.id,
      code: l.code,
      status: l.status,
      createdAt: big(l.createdAt),
      expiresAt: big(l.expiresAt),
      userId: l.userId,
    }),
    fromRow: (r) => ({
      id: r.id,
      code: r.code,
      status: r.status,
      createdAt: num(r.createdAt),
      expiresAt: num(r.expiresAt),
      userId: r.userId,
    }),
  },
  {
    key: 'queue',
    model: 'queueEntry',
    toRow: (q) => ({
      id: q.id,
      mode: q.mode,
      userIds: q.userIds,
      joinedAt: big(q.joinedAt),
      priority: q.priority,
    }),
    fromRow: (r) => ({
      id: r.id,
      mode: r.mode,
      userIds: r.userIds ?? [],
      joinedAt: num(r.joinedAt),
      priority: r.priority,
    }),
  },
  {
    key: 'matches',
    model: 'match',
    toRow: (m) => ({
      id: m.id,
      mode: m.mode,
      phase: m.phase,
      createdAt: big(m.createdAt),
      phaseStartedAt: big(m.phaseStartedAt),
      phaseEndsAt: big(m.phaseEndsAt),
      players: m.players,
      maps: m.maps,
      bans: m.bans,
      pickedMap: m.pickedMap,
      hostUserId: m.hostUserId,
      hostAttempt: m.hostAttempt,
      roomCode: m.roomCode,
      roomCodeHistory: m.roomCodeHistory,
      submissions: m.submissions,
      outcome: m.outcome,
      chat: m.chat,
      watchdogWarned: m.watchdogWarned,
      cancelReason: m.cancelReason,
      adminNote: m.adminNote,
      parties: m.parties,
      botPlan: m.botPlan,
    }),
    fromRow: (r) => ({
      id: r.id,
      mode: r.mode,
      phase: r.phase,
      createdAt: num(r.createdAt),
      phaseStartedAt: num(r.phaseStartedAt),
      phaseEndsAt: numOrNull(r.phaseEndsAt),
      players: r.players ?? [],
      maps: r.maps ?? [],
      bans: r.bans ?? [],
      pickedMap: r.pickedMap,
      hostUserId: r.hostUserId,
      hostAttempt: r.hostAttempt,
      roomCode: r.roomCode,
      roomCodeHistory: r.roomCodeHistory ?? [],
      submissions: r.submissions ?? [],
      outcome: r.outcome,
      chat: r.chat ?? [],
      watchdogWarned: r.watchdogWarned,
      cancelReason: r.cancelReason,
      adminNote: r.adminNote,
      parties: r.parties ?? [],
      botPlan: r.botPlan,
    }),
  },
  {
    key: 'outbox',
    model: 'botMessage',
    toRow: (m) => ({
      id: m.id,
      userId: m.userId,
      telegramId: m.telegramId,
      kind: m.kind,
      text: m.text,
      buttons: m.buttons,
      createdAt: big(m.createdAt),
      sentAt: big(m.sentAt),
      pressed: m.pressed,
    }),
    fromRow: (r) => ({
      id: r.id,
      userId: r.userId,
      telegramId: r.telegramId,
      kind: r.kind,
      text: r.text,
      buttons: r.buttons ?? [],
      createdAt: num(r.createdAt),
      sentAt: numOrNull(r.sentAt),
      pressed: r.pressed,
    }),
  },
  {
    key: 'friendRequests',
    model: 'friendRequest',
    toRow: (f) => ({
      id: f.id,
      fromUserId: f.fromUserId,
      toUserId: f.toUserId,
      status: f.status,
      createdAt: big(f.createdAt),
      decidedAt: big(f.decidedAt),
    }),
    fromRow: (r) => ({
      id: r.id,
      fromUserId: r.fromUserId,
      toUserId: r.toUserId,
      status: r.status,
      createdAt: num(r.createdAt),
      decidedAt: numOrNull(r.decidedAt),
    }),
  },
  {
    key: 'friendships',
    model: 'friendship',
    toRow: (f) => ({ id: f.id, aId: f.aId, bId: f.bId, createdAt: big(f.createdAt) }),
    fromRow: (r) => ({ id: r.id, aId: r.aId, bId: r.bId, createdAt: num(r.createdAt) }),
  },
  {
    key: 'directMessages',
    model: 'directMessage',
    toRow: (m) => ({
      id: m.id,
      fromUserId: m.fromUserId,
      toUserId: m.toUserId,
      text: m.text,
      createdAt: big(m.createdAt),
      readAt: big(m.readAt),
    }),
    fromRow: (r) => ({
      id: r.id,
      fromUserId: r.fromUserId,
      toUserId: r.toUserId,
      text: r.text,
      createdAt: num(r.createdAt),
      readAt: numOrNull(r.readAt),
    }),
  },
  {
    key: 'karmaRatings',
    model: 'karmaRating',
    toRow: (k) => ({
      id: k.id,
      matchId: k.matchId,
      raterId: k.raterId,
      targetId: k.targetId,
      value: k.value,
      createdAt: big(k.createdAt),
    }),
    fromRow: (r) => ({
      id: r.id,
      matchId: r.matchId,
      raterId: r.raterId,
      targetId: r.targetId,
      value: r.value,
      createdAt: num(r.createdAt),
    }),
  },
  {
    key: 'uploads',
    model: 'upload',
    toRow: (u) => ({
      id: u.id,
      userId: u.userId,
      matchId: u.matchId,
      kind: u.kind,
      filename: u.filename,
      storedName: u.storedName,
      mime: u.mime,
      size: u.size,
      sha256: u.sha256,
      phash: u.phash,
      createdAt: big(u.createdAt),
      deletedAt: big(u.deletedAt),
      data: u.data ?? null,
    }),
    fromRow: (r) => ({
      id: r.id,
      userId: r.userId,
      matchId: r.matchId,
      kind: r.kind,
      filename: r.filename,
      storedName: r.storedName,
      mime: r.mime,
      size: r.size,
      sha256: r.sha256,
      phash: r.phash,
      createdAt: num(r.createdAt),
      deletedAt: numOrNull(r.deletedAt),
      data: r.data ?? undefined,
    }),
  },
  {
    key: 'tournaments',
    model: 'tournament',
    toRow: (t) => ({
      id: t.id,
      title: t.title,
      mode: t.mode,
      format: t.format,
      capacity: t.capacity,
      prizeAmount: t.prizeAmount,
      prizeType: t.prizeType,
      prizeText: t.prizeText,
      status: t.status,
      startsAt: big(t.startsAt),
      createdBy: t.createdBy,
      createdAt: big(t.createdAt),
      finishedAt: big(t.finishedAt),
    }),
    fromRow: (r) => ({
      id: r.id,
      title: r.title,
      mode: r.mode,
      format: r.format,
      capacity: r.capacity,
      prizeAmount: r.prizeAmount,
      prizeType: r.prizeType,
      prizeText: r.prizeText,
      status: r.status,
      startsAt: num(r.startsAt),
      createdBy: r.createdBy,
      createdAt: num(r.createdAt),
      finishedAt: numOrNull(r.finishedAt),
    }),
  },
  {
    key: 'tournamentEntries',
    model: 'tournamentEntry',
    toRow: (e) => ({
      id: e.id,
      tournamentId: e.tournamentId,
      userId: e.userId,
      nickname: e.nickname,
      status: e.status,
      registeredAt: big(e.registeredAt),
      place: e.place,
    }),
    fromRow: (r) => ({
      id: r.id,
      tournamentId: r.tournamentId,
      userId: r.userId,
      nickname: r.nickname,
      status: r.status,
      registeredAt: num(r.registeredAt),
      place: r.place,
    }),
  },
  {
    key: 'tournamentMatches',
    model: 'tournamentMatch',
    toRow: (m) => ({
      id: m.id,
      tournamentId: m.tournamentId,
      round: m.round,
      position: m.position,
      aUserId: m.aUserId,
      bUserId: m.bUserId,
      scoreA: m.scoreA,
      scoreB: m.scoreB,
      status: m.status,
      reportedBy: m.reportedBy,
      reportedAt: big(m.reportedAt),
    }),
    fromRow: (r) => ({
      id: r.id,
      tournamentId: r.tournamentId,
      round: r.round,
      position: r.position,
      aUserId: r.aUserId,
      bUserId: r.bUserId,
      scoreA: r.scoreA,
      scoreB: r.scoreB,
      status: r.status,
      reportedBy: r.reportedBy,
      reportedAt: numOrNull(r.reportedAt),
    }),
  },
  {
    key: 'sanctions',
    model: 'sanction',
    toRow: (s) => ({
      id: s.id,
      userId: s.userId,
      level: s.level,
      reason: s.reason,
      issuedBy: s.issuedBy,
      startsAt: big(s.startsAt),
      expiresAt: big(s.expiresAt),
      status: s.status,
      liftedBy: s.liftedBy,
    }),
    fromRow: (r) => ({
      id: r.id,
      userId: r.userId,
      level: r.level,
      reason: r.reason,
      issuedBy: r.issuedBy,
      startsAt: num(r.startsAt),
      expiresAt: numOrNull(r.expiresAt),
      status: r.status,
      liftedBy: r.liftedBy,
    }),
  },
  {
    key: 'auditLog',
    model: 'auditLogEntry',
    toRow: (a) => ({
      id: a.id,
      actorId: a.actorId,
      action: a.action,
      targetType: a.targetType,
      targetId: a.targetId,
      reason: a.reason,
      meta: a.meta,
      createdAt: big(a.createdAt),
    }),
    fromRow: (r) => ({
      id: r.id,
      actorId: r.actorId,
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId,
      reason: r.reason,
      meta: r.meta ?? {},
      createdAt: num(r.createdAt),
    }),
  },
];

export interface PrismaStoreOptions {
  url: string;
  /** Для тестов: подмена клиента. */
  clientFactory?: () => Promise<any>;
  debounceMs?: number;
  log?: (message: string) => void;
}

/**
 * Хранилище на MySQL 8.4 через Prisma 7. Домен работает в памяти,
 * а изменения синхронизируются построчно (upsert/delete) в транзакциях.
 */
export class PrismaStore implements Persistence<Db> {
  readonly driver = 'sql' as const;
  data: Db = emptyDb();

  private client: any = null;
  private timer: NodeJS.Timeout | null = null;
  private syncing: Promise<void> = Promise.resolve();
  private hashes = new Map<string, string>();

  constructor(private readonly options: PrismaStoreOptions) {}

  /** Обращение к модели Prisma 8: db.orm.public.<Model> (модель — PascalCase). */
  private modelOf(client: any, model: string): any {
    const name = model.charAt(0).toUpperCase() + model.slice(1);
    return client.orm.public[name];
  }

  async init(): Promise<void> {
    this.client = this.options.clientFactory
      ? await this.options.clientFactory()
      : await this.createPrismaClient();
    for (const spec of COLLECTIONS) {
      const rows: any[] = await this.modelOf(this.client, spec.model).all();
      (this.data as unknown as Record<string, unknown>)[spec.key as string] = rows.map(spec.fromRow);
      for (const row of rows) {
        this.hashes.set(`${spec.key}:${row.id}`, serialize(spec.toRow(spec.fromRow(row))));
      }
    }
  }

  private async createPrismaClient(): Promise<any> {
    // Prisma 8: клиент из эмитированного контракта + pg-пул.
    // Снимаем sslmode (иначе pg трактует require как verify-full) и подключаемся
    // с rejectUnauthorized:false — как Prisma Compute/Aiven (самоподписанный сертификат).
    const url = new URL(this.options.url);
    url.searchParams.delete('sslmode');
    const pool = new pg.Pool({
      connectionString: url.toString(),
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 15_000,
    });
    return postgres({
      contract: contractFromJson<Contract>(contractJson),
      pg: pool,
    });
  }

  touch(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.sync().catch((error) => this.options.log?.(`sync failed: ${String(error)}`));
    }, this.options.debounceMs ?? 300);
    this.timer.unref?.();
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this.sync();
  }

  async close(): Promise<void> {
    await this.flush();
    if (this.client?.close) await this.client.close();
  }

  /** Построчная синхронизация: пишем только изменённые и удалённые записи. */
  async sync(): Promise<void> {
    if (!this.client) return;
    this.syncing = this.syncing.then(async () => {
      const pendingHashes = new Map<string, string | null>();
      const jobs: { model: string; row?: Record<string, unknown>; id?: string }[] = [];

      for (const spec of COLLECTIONS) {
        const entities = (this.data[spec.key] as unknown as any[]) ?? [];
        const seen = new Set<string>();
        for (const entity of entities) {
          const id = String(entity.id);
          seen.add(id);
          const row = spec.toRow(entity);
          const hash = serialize(row);
          const key = `${String(spec.key)}:${id}`;
          if (this.hashes.get(key) === hash) continue;
          jobs.push({ model: spec.model, row });
          pendingHashes.set(key, hash);
        }
        for (const key of [...this.hashes.keys()]) {
          const separator = key.indexOf(':');
          if (key.slice(0, separator) !== String(spec.key)) continue;
          const id = key.slice(separator + 1);
          if (seen.has(id)) continue;
          jobs.push({ model: spec.model, id });
          pendingHashes.set(key, null);
        }
      }

      if (!jobs.length) return;
      for (let i = 0; i < jobs.length; i += 200) {
        const chunk = jobs.slice(i, i + 200);
        await this.client.transaction(async (tx: any) => {
          for (const job of chunk) {
            const m = this.modelOf(tx, job.model);
            if (job.row) await m.upsert({ create: job.row, update: job.row });
            else await m.whereUnique({ id: job.id }).delete();
          }
        });
      }
      for (const [key, hash] of pendingHashes) {
        if (hash === null) this.hashes.delete(key);
        else this.hashes.set(key, hash);
      }
    });
    return this.syncing;
  }
}

export function createPrismaStore(url: string, options: Partial<PrismaStoreOptions> = {}): PrismaStore {
  return new PrismaStore({ url, ...options });
}
