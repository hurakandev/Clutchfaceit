import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { DEFAULT_DURATIONS, type AppOptions, type Config, type Durations } from './config';
import { GameError, badRequest, forbidden, notFound, unauthorized } from './errors';
import { Game } from './game';
import {
  Router,
  clientIp,
  errorBody,
  extractToken,
  json,
  readJson,
  readMultipart,
  type Ctx,
} from './http';
import { Store, newId, sleep } from './infra';
import { ITEM_CATALOG, itemById, rarityColor } from './items';
import { BackupService } from './backups';
import { buildCallbackData, parseUnsignedInitData, verifyInitData } from './telegram';
import { emptyDb, type BotMessage, type Db, type Role, type UploadKind, type User, type UserSettings } from './types';
import { createPrismaStore, prismaAvailable } from './store/prisma-store';
import type { Persistence } from './store/persistence';

export interface AppHandle {
  server: http.Server;
  game: Game;
  store: Persistence<Db>;
  config: Config & { devMode: boolean; botUsername: string | null; driver: string; botTransport: 'node' | 'python' };
  backups: BackupService | null;
  listen(port: number): Promise<number>;
  close(): Promise<void>;
  tick(): void;
}

const STAFF_ROLES: Role[] = ['MODERATOR', 'ADMIN', 'OWNER'];
const ADMIN_ROLES: Role[] = ['ADMIN', 'OWNER'];

export function createApp(opts: AppOptions = {}): AppHandle {
  const now = opts.now ?? (() => Date.now());
  const durations: Durations = { ...DEFAULT_DURATIONS, ...opts.durations };
  const dataDir = path.join(process.cwd(), 'server', 'data');
  const dataFile =
    opts.dataFile === undefined ? path.join(dataDir, 'db.json') : opts.dataFile;
  const uploadsDir = opts.uploadsDir ?? path.join(dataDir, 'uploads');
  const botToken = opts.botToken ?? process.env.TELEGRAM_BOT_TOKEN ?? null;
  const botUsername = process.env.BOT_USERNAME ?? null;
  const adminKey = opts.adminKey ?? process.env.ADMIN_KEY ?? 'dev-admin';
  const devMode = process.env.DEV_MODE !== '0';
  const uploadSecret = process.env.UPLOAD_SECRET ?? createHash('sha256').update(`uploads:${adminKey}`).digest('hex');
  /** Транспорт Telegram: node (встроенный long polling) или python (bot/). */
  const botTransport: 'node' | 'python' = process.env.BOT_TRANSPORT === 'python' ? 'python' : 'node';
  const botServiceKey = process.env.BOT_SERVICE_KEY ?? '';
  const botPolling = botTransport === 'node' && process.env.BOT_POLLING !== '0';

  const requestedDriver = (opts.driver ?? process.env.DB_DRIVER ?? 'json') as 'json' | 'sql';
  const driver = requestedDriver === 'sql' && prismaAvailable() ? 'sql' : 'json';
  const store: Persistence<Db> =
    driver === 'sql' ? createPrismaStore(process.env.DATABASE_URL ?? '') : new Store<Db>(dataFile, emptyDb);

  // Бэкапы (только с Postgres): gzip-снапшоты состояния, хранятся в отдельной таблице.
  const backups = driver === 'sql'
    ? new BackupService(() => store.data, {
        url: process.env.DATABASE_URL ?? '',
        log: (message) => console.warn(`[backup] ${message}`),
      })
    : null;

  const config = { durations, botToken, adminKey, devMode, botUsername, driver, botTransport };

  const clients = new Map<string, Set<http.ServerResponse>>();

  function snapshotFor(userId: string) {
    try {
      return game.snapshot(userId);
    } catch {
      return null;
    }
  }

  function writeSnapshot(res: http.ServerResponse, userId: string): void {
    const snapshot = snapshotFor(userId);
    if (snapshot) res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);
  }

  function broadcast(): void {
    for (const [userId, sockets] of clients) {
      for (const res of sockets) writeSnapshot(res, userId);
    }
  }

  function sendToTelegram(message: BotMessage): void {
    // Внешний транспорт (bot/main.py) сам забирает сообщения из outbox.
    if (botTransport === 'python') return;
    if (!botToken || !message.telegramId) return;
    let flat = 0;
    const inline_keyboard = message.buttons.map((row) =>
      row.map((button) => ({ text: button.text, callback_data: buildCallbackData(message.id, flat++) })),
    );
    void fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: message.telegramId,
        text: message.text,
        reply_markup: inline_keyboard.length ? { inline_keyboard } : undefined,
      }),
    })
      .then((res) => {
        if (res.ok) game.markMessageSent(message.id);
      })
      .catch(() => undefined);
  }

  const game = new Game({
    store,
    now,
    durations,
    uploadsDir,
    uploadSecret,
    log: (message) => console.warn(`[uploads] ${message}`),
    onChange: broadcast,
    onSend: sendToTelegram,
  });

  const timer =
    opts.ticker === false
      ? null
      : setInterval(() => {
          try {
            game.tick();
          } catch (error) {
            console.error('[tick]', error);
          }
        }, opts.tickMs ?? 250);
  timer?.unref?.();

  // Расписание бэкапов: каждые 6 часов снимаем снапшот.
  const backupTimer = backups
    ? setInterval(() => {
        void backups.create().catch((error: unknown) => console.error('[backup]', error));
      }, 6 * 60 * 60_000)
    : null;
  backupTimer?.unref?.();
  if (backups) {
    // Первый снапшот — через минуту после старта.
    const first = setTimeout(() => void backups.create().catch((error: unknown) => console.error('[backup]', error)), 60_000);
    first.unref?.();
  }

  // ------------------------------------------------------------------ роутер

  const router = new Router();

  const sessionUser = (ctx: Ctx): User | null => (ctx.token ? game.resolveSession(ctx.token) : null);

  const requireUser = (ctx: Ctx): User => {
    const user = sessionUser(ctx);
    if (!user) throw unauthorized();
    return user;
  };

  const hasAdminKey = (ctx: Ctx): boolean => ctx.req.headers['x-admin-key'] === adminKey;

  /** Персонал из admin-key: системный OWNER-аккаунт (ТЗ п. 16.1: OWNER защищён). */
  const adminActor = (): User => {
    const existing = store.data.users.find((u) => u.role === 'OWNER' && !u.isBot);
    return existing ?? game.createUser({ nickname: 'admin', role: 'OWNER' });
  };

  const requireStaff = (ctx: Ctx): User | null => {
    if (hasAdminKey(ctx)) return null;
    const user = requireUser(ctx);
    if (!STAFF_ROLES.includes(user.role)) throw forbidden('STAFF_ONLY', 'Доступно только персоналу.');
    return user;
  };

  const staffActorId = (ctx: Ctx): string => {
    if (hasAdminKey(ctx)) return adminActor().id;
    const user = requireUser(ctx);
    if (!ADMIN_ROLES.includes(user.role)) throw forbidden('ADMIN_ONLY', 'Требуются права ADMIN.');
    return user.id;
  };

  const requireDev = (): void => {
    if (!devMode) throw forbidden('DEV_DISABLED', 'Dev-режим отключён.');
  };

  /** Внутренний API для Python-бота: сервисный ключ, либо dev-режим без ключа. */
  const requireBotService = (ctx: Ctx): void => {
    if (botServiceKey) {
      if (ctx.req.headers['x-service-key'] !== botServiceKey) {
        throw forbidden('BOT_FORBIDDEN', 'Неверный сервисный ключ бота.');
      }
      return;
    }
    if (!devMode) throw forbidden('BOT_DISABLED', 'Сервисный ключ бота не настроен.');
  };

  router.add('GET', '/api/v1/health', () => ({ ok: true, now: now(), driver }));

  router.add('GET', '/api/v1/config', () => ({
    devMode,
    botUsername,
    driver,
    botTransport,
    deepLinkTemplate: botUsername ? `https://t.me/${botUsername}?start=login_%s` : null,
    supportUrl: process.env.SUPPORT_URL ?? null,
    botTokenHash: botToken
      ? createHash('sha256').update(botToken).digest('hex').slice(0, 8)
      : null,
  }));

  // --- авторизация

  router.add('POST', '/api/v1/auth/telegram', (ctx) => {
    const initData = String(ctx.body?.initData ?? '');
    if (!initData) throw badRequest('NO_INIT_DATA', 'Не передан initData.');
    const profile = botToken ? verifyInitData(initData, botToken) : devMode ? parseUnsignedInitData(initData) : null;
    if (!profile) throw unauthorized('Не удалось проверить данные Telegram.');
    const user = game.upsertTelegramUser(profile);
    const token = game.createSession(user.id);
    return { token, me: game.snapshot(user.id).me };
  });

  router.add('POST', '/api/v1/auth/link/request', () => {
    const link = game.requestLoginLink();
    return {
      loginId: link.id,
      code: link.code,
      expiresAt: link.expiresAt,
      deepLink: botUsername ? `https://t.me/${botUsername}?start=login_${link.id}` : null,
    };
  });

  router.add('POST', '/api/v1/auth/link/poll', (ctx) => {
    const loginId = String(ctx.body?.loginId ?? '');
    if (!loginId) throw badRequest('NO_LOGIN_ID', 'Не передан loginId.');
    const result = game.pollLoginLink(loginId);
    if (result.status !== 'ok') return { status: 'pending' as const };
    return { status: 'ok' as const, token: result.token, me: game.snapshot(result.userId).me };
  });

  router.add('POST', '/api/v1/auth/dev', (ctx) => {
    requireDev();
    const nickname = String(ctx.body?.nickname ?? '').trim();
    if (nickname.length < 2 || nickname.length > 24) throw badRequest('BAD_NICKNAME', 'Никнейм: 2–24 символа.');
    const existing = store.data.users.find((u) => u.nickname.toLowerCase() === nickname.toLowerCase() && !u.isBot);
    const user = existing ?? game.createUser({ nickname });
    const token = game.createSession(user.id);
    return { token, me: game.snapshot(user.id).me };
  });

  router.add('POST', '/api/v1/auth/logout', (ctx) => {
    if (ctx.token) game.revokeSession(ctx.token);
    return { ok: true };
  });

  // --- профиль и состояние

  router.add('GET', '/api/v1/me', (ctx) => game.snapshot(requireUser(ctx).id).me);
  router.add('GET', '/api/v1/state', (ctx) => game.snapshot(requireUser(ctx).id));

  // --- кастомизация профиля (ТЗ п. 5.1: аватар, баннер, описание)

  router.add('PUT', '/api/v1/profile', (ctx) => {
    const user = requireUser(ctx);
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const bio = 'bio' in body ? (typeof body.bio === 'string' ? body.bio : null) : undefined;
    const avatarUploadId = 'avatarUploadId' in body ? (body.avatarUploadId ? String(body.avatarUploadId) : null) : undefined;
    const bannerUploadId = 'bannerUploadId' in body ? (body.bannerUploadId ? String(body.bannerUploadId) : null) : undefined;
    if (bio !== undefined && bio !== null && bio.length > 150) throw badRequest('BIO_TOO_LONG', 'Описание не длиннее 150 символов.');
    if (avatarUploadId) {
      const upload = game.uploads.get(avatarUploadId);
      if (upload.userId !== user.id) throw forbidden('UPLOAD_FORBIDDEN', 'Это не ваш файл.');
      if (upload.kind !== 'AVATAR') throw badRequest('WRONG_KIND', 'Файл не подходит для аватара.');
    }
    if (bannerUploadId) {
      const upload = game.uploads.get(bannerUploadId);
      if (upload.userId !== user.id) throw forbidden('UPLOAD_FORBIDDEN', 'Это не ваш файл.');
      if (upload.kind !== 'BANNER') throw badRequest('WRONG_KIND', 'Файл не подходит для баннера.');
    }
    if (typeof body.nickname === 'string' && body.nickname.trim()) {
      game.changeNickname(user.id, body.nickname);
    }
    const updated = game.updateProfile(user.id, {
      bio,
      avatarUploadId,
      bannerUploadId,
    });
    return { me: game.snapshot(updated.id).me };
  });

  // --- настройки пользователя

  router.add('GET', '/api/v1/settings', (ctx) => ({ settings: game.userSettings(requireUser(ctx).id) }));

  router.add('PUT', '/api/v1/settings', (ctx) => {
    const user = requireUser(ctx);
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const patch: Partial<UserSettings> = {};
    if (typeof body.notifyMatches === 'boolean') patch.notifyMatches = body.notifyMatches;
    if (typeof body.notifyMessages === 'boolean') patch.notifyMessages = body.notifyMessages;
    if (typeof body.notifyNews === 'boolean') patch.notifyNews = body.notifyNews;
    if (body.language === 'ru' || body.language === 'en') patch.language = body.language;
    if (body.theme === 'dark' || body.theme === 'light') patch.theme = body.theme;
    return { settings: game.updateUserSettings(user.id, patch) };
  });

  // --- инвентарь

  router.add('GET', '/api/v1/inventory', (ctx) => {
    const user = requireUser(ctx);
    const items = (user.items ?? []).map((it) => {
      const def = itemById(it.itemId);
      return {
        id: it.id,
        itemId: it.itemId,
        name: def?.name ?? it.itemId,
        kind: def?.kind ?? 'BADGE',
        rarity: def?.rarity ?? 'COMMON',
        color: def ? rarityColor(def.rarity) : '#9ca3af',
        acquiredAt: it.acquiredAt,
        source: it.source,
      };
    });
    const catalog = ITEM_CATALOG.map((def) => ({
      id: def.id,
      name: def.name,
      kind: def.kind,
      rarity: def.rarity,
      color: rarityColor(def.rarity),
      description: def.description,
      source: def.source,
    }));
    return { items, catalog };
  });
  router.add('GET', '/api/v1/matches/history', (ctx) => ({ matches: game.history(requireUser(ctx).id) }));
  router.add('GET', '/api/v1/matches/current', (ctx) => {
    const user = requireUser(ctx);
    return { match: game.currentMatch(user.id) ? game.snapshot(user.id).match : null };
  });
  router.add('GET', '/api/v1/players', (ctx) => ({ players: game.directory(requireUser(ctx).id) }));
  router.add('GET', '/api/v1/players/:id', (ctx) => ({ player: game.playerProfile(requireUser(ctx).id, ctx.params.id) }));

  // --- SSE

  router.add('GET', '/api/v1/events', (ctx) => {
    const user = requireUser(ctx);
    const res = ctx.res;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');
    if (!clients.has(user.id)) clients.set(user.id, new Set());
    clients.get(user.id)!.add(res);
    writeSnapshot(res, user.id);
    const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
    ping.unref?.();
    ctx.req.on('close', () => {
      clearInterval(ping);
      clients.get(user.id)?.delete(res);
      if (!clients.get(user.id)?.size) clients.delete(user.id);
    });
    return undefined;
  });

  // --- матчмейкинг

  router.add('POST', '/api/v1/matchmaking/search', (ctx) => {
    const user = requireUser(ctx);
    const mode = ctx.body?.mode === '1v1' ? '1v1' : '5v5';
    const party = Array.isArray(ctx.body?.party) ? ctx.body.party.map((x: unknown) => String(x)) : [];
    game.enqueue(user.id, mode, party);
    return game.snapshot(user.id);
  });

  router.add('DELETE', '/api/v1/matchmaking/search', (ctx) => {
    const user = requireUser(ctx);
    game.dequeue(user.id);
    return { ok: true };
  });

  // --- матч

  router.add('POST', '/api/v1/matches/:id/accept', (ctx) => {
    const user = requireUser(ctx);
    game.accept(ctx.params.id, user.id);
    return game.snapshot(user.id);
  });

  router.add('POST', '/api/v1/matches/:id/decline', (ctx) => {
    const user = requireUser(ctx);
    game.decline(ctx.params.id, user.id);
    return game.snapshot(user.id);
  });

  router.add('POST', '/api/v1/matches/:id/ban', (ctx) => {
    const user = requireUser(ctx);
    game.banMap(ctx.params.id, user.id, String(ctx.body?.map ?? ''));
    return game.snapshot(user.id);
  });

  router.add('POST', '/api/v1/matches/:id/room', (ctx) => {
    const user = requireUser(ctx);
    game.publishRoom(ctx.params.id, user.id, String(ctx.body?.code ?? ''));
    return game.snapshot(user.id);
  });

  router.add('POST', '/api/v1/matches/:id/result', (ctx) => {
    const user = requireUser(ctx);
    game.submitResult(ctx.params.id, user.id, {
      won: Boolean(ctx.body?.won),
      ourScore: Number(ctx.body?.ourScore),
      theirScore: Number(ctx.body?.theirScore),
      uploadId: ctx.body?.uploadId ? String(ctx.body.uploadId) : null,
    });
    return game.snapshot(user.id);
  });

  router.add('POST', '/api/v1/matches/:id/confirm', (ctx) => {
    const user = requireUser(ctx);
    game.confirmOpponent(ctx.params.id, user.id);
    return game.snapshot(user.id);
  });

  router.add('POST', '/api/v1/matches/:id/dispute', (ctx) => {
    const user = requireUser(ctx);
    game.dispute(ctx.params.id, user.id, ctx.body?.uploadId ? String(ctx.body.uploadId) : null);
    return game.snapshot(user.id);
  });

  router.add('POST', '/api/v1/matches/:id/leave', (ctx) => {
    const user = requireUser(ctx);
    game.leaveMatch(ctx.params.id, user.id);
    return game.snapshot(user.id);
  });

  router.add('POST', '/api/v1/matches/:id/chat', (ctx) => {
    const user = requireUser(ctx);
    const channel = ctx.body?.channel === 'ct' || ctx.body?.channel === 't' ? ctx.body.channel : 'all';
    game.sendChat(ctx.params.id, user.id, channel, String(ctx.body?.text ?? ''));
    return game.snapshot(user.id);
  });

  // --- друзья

  router.add('GET', '/api/v1/friends', (ctx) => {
    const user = requireUser(ctx);
    return { friends: game.social.friends(user.id), requests: game.social.requests(user.id) };
  });

  router.add('GET', '/api/v1/friends/search', (ctx) => {
    const user = requireUser(ctx);
    return { players: game.social.search(user.id, ctx.query.get('q') ?? '') };
  });

  router.add('POST', '/api/v1/friends/requests', (ctx) => {
    const user = requireUser(ctx);
    const targetId = String(ctx.body?.toUserId ?? '');
    if (!targetId) throw badRequest('NO_TARGET', 'Не указан игрок.');
    const request = game.social.sendRequest(user.id, targetId);
    return { request };
  });

  router.add('POST', '/api/v1/friends/requests/:id/accept', (ctx) => {
    const user = requireUser(ctx);
    return { request: game.social.accept(user.id, ctx.params.id) };
  });

  router.add('POST', '/api/v1/friends/requests/:id/decline', (ctx) => {
    const user = requireUser(ctx);
    return { request: game.social.decline(user.id, ctx.params.id) };
  });

  router.add('DELETE', '/api/v1/friends/:id', (ctx) => {
    const user = requireUser(ctx);
    game.social.removeFriend(user.id, ctx.params.id);
    return { ok: true };
  });

  // --- личные сообщения

  router.add('GET', '/api/v1/dm', (ctx) => {
    const user = requireUser(ctx);
    return { conversations: game.social.conversations(user.id), unread: game.social.unreadTotal(user.id) };
  });

  router.add('GET', '/api/v1/dm/:userId', (ctx) => {
    const user = requireUser(ctx);
    return { messages: game.social.conversation(user.id, ctx.params.userId, { markRead: true }) };
  });

  router.add('POST', '/api/v1/dm/:userId', (ctx) => {
    const user = requireUser(ctx);
    const message = game.social.sendMessage(user.id, ctx.params.userId, String(ctx.body?.text ?? ''));
    game.sendMessage(ctx.params.userId, 'dm', {
      text: `💬 ${user.nickname}: ${message.text.slice(0, 120)}`,
      buttons: [[{ text: 'Ответить в CLUTCH.GG', action: 'open' }]],
    });
    return { message };
  });

  // --- карма

  router.add('GET', '/api/v1/karma/:userId', (ctx) => ({ karma: game.karma.summary(ctx.params.userId) }));

  router.add('GET', '/api/v1/karma/pending/:matchId', (ctx) => {
    const user = requireUser(ctx);
    const match = game.matchOrThrow(ctx.params.matchId);
    return {
      pending: game.karma.pendingTargets(match, user.id).map((u) => ({ id: u.id, nickname: u.nickname })),
    };
  });

  router.add('POST', '/api/v1/karma', (ctx) => {
    const user = requireUser(ctx);
    const match = game.matchOrThrow(String(ctx.body?.matchId ?? ''));
    const result = game.karma.rate({
      match,
      raterId: user.id,
      targetId: String(ctx.body?.targetId ?? ''),
      value: Number(ctx.body?.value),
    });
    return result;
  });

  // --- загрузка скриншотов

  router.add('POST', '/api/v1/uploads', async (ctx) => {
    const user = requireUser(ctx);
    const { fields, files } = await readMultipart(ctx.req, 11 * 1024 * 1024);
    const file = files[0];
    if (!file) throw badRequest('NO_FILE', 'Файл не передан.');
    const kind: UploadKind = ['RESULT', 'DISPUTE', 'AVATAR', 'BANNER'].includes(fields.kind)
      ? (fields.kind as UploadKind)
      : 'RESULT';
    const upload = await game.uploads.save({
      userId: user.id,
      matchId: fields.matchId ?? null,
      kind,
      declaredMime: file.mime,
      filename: file.filename,
      bytes: file.bytes,
    });
    game.audit({
      actorId: user.id,
      action: 'uploads.create',
      targetType: 'upload',
      targetId: upload.id,
      meta: { kind, size: upload.size },
    });
    return {
      upload: {
        id: upload.id,
        mime: upload.mime,
        size: upload.size,
        sha256: upload.sha256,
        phash: upload.phash,
        url: `/api/v1/uploads/${upload.id}?token=${game.uploads.sign(upload.id)}`,
      },
    };
  });

  // Список загрузок текущего игрока (для выбора уже загруженных фото, напр. баннер).
  router.add('GET', '/api/v1/uploads/my', (ctx) => {
    const user = requireUser(ctx);
    const kind = ctx.query.get('kind');
    const uploads = store.data.uploads
      .filter((u) => u.userId === user.id && u.deletedAt === null && (!kind || u.kind === kind))
      .slice(-60)
      .reverse()
      .map((u) => ({
        id: u.id,
        kind: u.kind,
        mime: u.mime,
        size: u.size,
        createdAt: u.createdAt,
        url: `/api/v1/uploads/${u.id}?token=${game.uploads.sign(u.id)}`,
      }));
    return { uploads };
  });

  router.add('GET', '/api/v1/uploads/:id', (ctx) => {
    const upload = game.uploads.get(ctx.params.id);
    // Публичные медиа профиля (аватар/баннер) отдаются без авторизации (ТЗ п. 2.4).
    if (upload.kind !== 'AVATAR' && upload.kind !== 'BANNER') {
      const token = ctx.query.get('token');
      let allowed = token ? game.uploads.verify(upload.id, token) : false;
      if (!allowed) {
        const user = sessionUser(ctx);
        const staff = !!user && STAFF_ROLES.includes(user.role);
        allowed = !!user && game.uploads.canView(upload, { id: user.id, staff });
      }
      if (!allowed) throw forbidden('UPLOAD_FORBIDDEN', 'Нет доступа к файлу.');
    }
    const bytes = game.uploads.read(upload);
    ctx.res.writeHead(200, {
      'Content-Type': upload.mime,
      'Content-Length': bytes.length,
      'Cache-Control': upload.kind === 'AVATAR' || upload.kind === 'BANNER' ? 'public, max-age=86400' : 'private, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    });
    ctx.res.end(bytes);
    return undefined;
  });

  // --- турниры

  router.add('GET', '/api/v1/tournaments', (ctx) => {
    const mode = ctx.query.get('mode');
    const tournaments = game.tournaments.list({
      mode: mode === '5v5' || mode === '1v1' ? mode : undefined,
      status: ctx.query.get('status') ?? undefined,
    });
    return {
      tournaments: tournaments.map((t) => ({
        ...t,
        registered: game.tournaments.entries(t.id).length,
      })),
    };
  });

  router.add('GET', '/api/v1/tournaments/:id', (ctx) => {
    const tournament = game.tournaments.get(ctx.params.id);
    const user = sessionUser(ctx);
    return {
      tournament: { ...tournament, registered: game.tournaments.entries(tournament.id).length },
      entries: game.tournaments.entries(tournament.id),
      matches: game.tournaments.matches(tournament.id),
      standings: game.tournaments.standings(tournament.id),
      prizes: game.tournaments.prizeSplit(tournament.prizeAmount),
      myEntry: user ? game.tournaments.entryOf(tournament.id, user.id) ?? null : null,
    };
  });

  router.add('POST', '/api/v1/tournaments/:id/register', (ctx) => {
    const user = requireUser(ctx);
    return { entry: game.tournaments.register(user.id, ctx.params.id) };
  });

  router.add('DELETE', '/api/v1/tournaments/:id/register', (ctx) => {
    const user = requireUser(ctx);
    game.tournaments.unregister(user.id, ctx.params.id);
    return { ok: true };
  });

  // --- админ-панель

  router.add('GET', '/api/v1/admin/stats', (ctx) => {
    requireStaff(ctx);
    return game.adminStats();
  });

  router.add('GET', '/api/v1/admin/users', (ctx) => {
    requireStaff(ctx);
    return { users: game.adminUsers(ctx.query.get('q') ?? '') };
  });

  router.add('POST', '/api/v1/admin/users/:id/elo', (ctx) => {
    const actor = staffActorId(ctx);
    const value = Number(ctx.body?.value);
    if (!Number.isFinite(value)) throw badRequest('BAD_VALUE', 'Не передано значение ELO.');
    const updated = game.setElo(ctx.params.id, value);
    game.audit({
      actorId: actor,
      action: 'players.elo.adjust',
      targetType: 'user',
      targetId: ctx.params.id,
      reason: String(ctx.body?.reason ?? ''),
      meta: { value },
    });
    return { me: game.snapshot(updated.id).me };
  });

  router.add('POST', '/api/v1/admin/users/:id/sanction', (ctx) => {
    const actor = staffActorId(ctx);
    const level = String(ctx.body?.level ?? 'L1_WARNING');
    const hours = Number(ctx.body?.hours ?? 0);
    const sanction = game.issueSanction(actor, {
      userId: ctx.params.id,
      level: level as never,
      reason: String(ctx.body?.reason ?? ''),
      durationMs: Number.isFinite(hours) && hours > 0 ? hours * 3_600_000 : null,
    });
    return { sanction };
  });

  router.add('POST', '/api/v1/admin/sanctions/:id/lift', (ctx) => {
    const actor = staffActorId(ctx);
    return { sanction: game.liftSanction(actor, ctx.params.id, String(ctx.body?.reason ?? '')) };
  });

  router.add('POST', '/api/v1/admin/users/:id/role', (ctx) => {
    const actor = staffActorId(ctx);
    const role = String(ctx.body?.role ?? 'PLAYER') as Role;
    return { user: { id: game.setRole(actor, ctx.params.id, role).id, role } };
  });

  router.add('POST', '/api/v1/admin/users/:id/revoke-sessions', (ctx) => {
    const actor = staffActorId(ctx);
    return { revoked: game.revokeUserSessions(actor, ctx.params.id) };
  });

  router.add('POST', '/api/v1/admin/users/:id/gameid', (ctx) => {
    const actor = staffActorId(ctx);
    const value = ctx.body?.value === null || ctx.body?.value === undefined ? null : String(ctx.body.value);
    return { me: game.snapshot(game.setCfProfileId(actor, ctx.params.id, value).id).me };
  });

  router.add('GET', '/api/v1/admin/sanctions', (ctx) => {
    requireStaff(ctx);
    return { sanctions: game.activeSanctions() };
  });

  router.add('POST', '/api/v1/admin/announcements', (ctx) => {
    const actor = staffActorId(ctx);
    const text = String(ctx.body?.text ?? '').trim();
    if (!text || text.length > 1000) throw badRequest('BAD_TEXT', 'Текст объявления: 1–1000 символов.');
    const sent = game.announce(text);
    game.audit({ actorId: actor, action: 'announcements.send', targetType: 'system', targetId: 'broadcast', meta: { recipients: sent } });
    return { sent };
  });

  router.add('GET', '/api/v1/admin/matches', (ctx) => {
    requireStaff(ctx);
    return {
      matches: game.adminMatches().map((m) => {
        const captains = new Map<string, boolean>();
        for (const side of ['ct', 't'] as const) {
          const onSide = m.players.filter((p) => p.side === side);
          const captain = onSide.reduce((best, p) => (p.elo > best.elo ? p : best), onSide[0]);
          if (captain) captains.set(captain.userId, true);
        }
        return {
          id: m.id,
          mode: m.mode,
          phase: m.phase,
          createdAt: m.createdAt,
          pickedMap: m.pickedMap,
          roomCode: m.roomCode,
          adminNote: m.adminNote,
          cancelReason: m.cancelReason,
          bans: m.bans,
          players: m.players.map((p) => ({
            userId: p.userId,
            nickname: p.nickname,
            side: p.side,
            elo: p.elo,
            isCaptain: captains.get(p.userId) === true,
          })),
          submissions: m.submissions.map((s) => ({
            userId: s.userId,
            nickname: m.players.find((p) => p.userId === s.userId)?.nickname ?? '?',
            side: s.side,
            ctScore: s.ctScore,
            tScore: s.tScore,
            uploadId: s.uploadId,
            uploadUrl: s.uploadId ? `/api/v1/uploads/${s.uploadId}?token=${game.uploads.sign(s.uploadId)}` : null,
            isCaptain: captains.get(s.userId) === true,
          })),
        };
      }),
    };
  });

  router.add('POST', '/api/v1/admin/matches/:id/resolve', (ctx) => {
    const actor = staffActorId(ctx);
    const match = game.adminResolve(
      ctx.params.id,
      Number(ctx.body?.ctScore),
      Number(ctx.body?.tScore),
      String(ctx.body?.reason ?? ''),
    );
    game.audit({
      actorId: actor,
      action: 'matches.result.reverse',
      targetType: 'match',
      targetId: match.id,
      reason: String(ctx.body?.reason ?? ''),
    });
    return { ok: true };
  });

  router.add('POST', '/api/v1/admin/matches/:id/cancel', (ctx) => {
    const actor = staffActorId(ctx);
    const match = game.adminCancel(ctx.params.id, String(ctx.body?.reason ?? 'Решение администратора.'));
    game.audit({ actorId: actor, action: 'matches.cancel', targetType: 'match', targetId: match.id });
    return { ok: true };
  });

  router.add('GET', '/api/v1/admin/tournaments', (ctx) => {
    requireStaff(ctx);
    return {
      tournaments: game.tournaments.list().map((t) => ({
        ...t,
        registered: game.tournaments.entries(t.id).length,
      })),
    };
  });

  router.add('POST', '/api/v1/admin/tournaments', (ctx) => {
    const actor = staffActorId(ctx);
    const user = game.userById(actor)!;
    const tournament = game.tournaments.create(user, {
      title: String(ctx.body?.title ?? ''),
      mode: ctx.body?.mode === '1v1' ? '1v1' : '5v5',
      capacity: Number(ctx.body?.capacity ?? 8),
      prizeAmount: Number(ctx.body?.prizeAmount ?? 0),
      prizeType: (ctx.body?.prizeType ?? 'NONE') as never,
      prizeText: String(ctx.body?.prizeText ?? ''),
      startsAt: Number(ctx.body?.startsAt ?? now() + 24 * 3_600_000),
      publish: ctx.body?.publish !== false,
    });
    return { tournament };
  });

  router.add('POST', '/api/v1/admin/tournaments/:id/publish', (ctx) => {
    const actor = staffActorId(ctx);
    return { tournament: game.tournaments.publish(game.userById(actor)!, ctx.params.id) };
  });

  router.add('POST', '/api/v1/admin/tournaments/:id/cancel', (ctx) => {
    const actor = staffActorId(ctx);
    const user = game.userById(actor)!;
    return {
      tournament: game.tournaments.cancel(user, ctx.params.id, String(ctx.body?.reason ?? 'Без причины')),
    };
  });

  router.add('DELETE', '/api/v1/admin/tournaments/:id', (ctx) => {
    const actor = staffActorId(ctx);
    const user = game.userById(actor)!;
    game.tournaments.remove(user, ctx.params.id);
    return { ok: true };
  });

  router.add('POST', '/api/v1/admin/tournaments/:id/close-registration', (ctx) => {
    const actor = staffActorId(ctx);
    const user = game.userById(actor)!;
    return {
      tournament: game.tournaments.closeRegistration(user, ctx.params.id, {
        shrink: ctx.body?.shrink !== false,
      }),
    };
  });

  router.add('POST', '/api/v1/admin/tournaments/:id/finish', (ctx) => {
    const actor = staffActorId(ctx);
    const user = game.userById(actor)!;
    return { tournament: game.tournaments.finish(user, ctx.params.id) };
  });

  router.add('POST', '/api/v1/admin/tournaments/:id/matches/:matchId/result', (ctx) => {
    const actor = staffActorId(ctx);
    const user = game.userById(actor)!;
    return {
      match: game.tournaments.reportResult(user, ctx.params.matchId, {
        scoreA: Number(ctx.body?.scoreA),
        scoreB: Number(ctx.body?.scoreB),
        noShow: Boolean(ctx.body?.noShow),
      }),
    };
  });

  router.add('GET', '/api/v1/admin/audit', (ctx) => {
    requireStaff(ctx);
    const limit = Math.min(200, Number(ctx.query.get('limit') ?? 50));
    return { entries: store.data.auditLog.slice(0, limit) };
  });

  // --- бэкапы (STAFF)

  router.add('GET', '/api/v1/admin/backups', async (ctx) => {
    requireStaff(ctx);
    return { backups: backups ? await backups.list() : [] };
  });

  router.add('POST', '/api/v1/admin/backups', async (ctx) => {
    requireStaff(ctx);
    if (!backups) throw badRequest('BACKUPS_OFF', 'Бэкапы доступны только с PostgreSQL.');
    const backup = await backups.create();
    game.audit({ actorId: sessionUser(ctx)?.id ?? '', action: 'backup.create', targetType: 'backup', targetId: backup?.id ?? '' });
    return { backup };
  });

  router.add('GET', '/api/v1/admin/backups/:id/download', async (ctx) => {
    requireStaff(ctx);
    if (!backups) throw badRequest('BACKUPS_OFF', 'Бэкапы доступны только с PostgreSQL.');
    const found = await backups.get(ctx.params.id);
    if (!found) throw notFound('BACKUP_NOT_FOUND', 'Бэкап не найден.');
    ctx.res.writeHead(200, {
      'Content-Type': 'application/gzip',
      'Content-Disposition': `attachment; filename="clutch-backup-${found.meta.id}.json.gz"`,
      'Content-Length': found.payload.length,
      'X-Content-Type-Options': 'nosniff',
    });
    ctx.res.end(found.payload);
    return undefined;
  });

  router.add('GET', '/api/v1/admin/uploads', (ctx) => {
    requireStaff(ctx);
    return {
      uploads: store.data.uploads
        .slice(-100)
        .reverse()
        .map((u) => ({
          id: u.id,
          userId: u.userId,
          matchId: u.matchId,
          kind: u.kind,
          size: u.size,
          mime: u.mime,
          sha256: u.sha256,
          phash: u.phash,
          createdAt: u.createdAt,
          deletedAt: u.deletedAt,
          url: `/api/v1/uploads/${u.id}?token=${game.uploads.sign(u.id)}`,
        })),
    };
  });

  // --- внутренний API Python-бота (ТЗ п. 2.7)

  router.add('POST', '/api/v1/bot/update', (ctx) => {
    requireBotService(ctx);
    const update = ctx.body?.update ?? ctx.body;
    if (!update || typeof update !== 'object') throw badRequest('BAD_UPDATE', 'Не передан update.');
    game.handleBotUpdate(update as never);
    return { ok: true };
  });

  router.add('GET', '/api/v1/bot/outbox', (ctx) => {
    requireBotService(ctx);
    const limit = Math.min(50, Number(ctx.query.get('limit') ?? 20));
    return {
      messages: game.pendingOutbox(limit).map((message) => ({
        id: message.id,
        kind: message.kind,
        telegramId: message.telegramId,
        text: message.text,
        buttons: message.buttons,
      })),
    };
  });

  router.add('POST', '/api/v1/bot/outbox/:id/sent', (ctx) => {
    requireBotService(ctx);
    game.markMessageSent(ctx.params.id);
    return { ok: true };
  });

  // --- dev

  router.add('GET', '/api/v1/dev/outbox', (ctx) => {
    requireDev();
    const userId = ctx.query.get('userId');
    const limit = Math.min(100, Number(ctx.query.get('limit') ?? 30));
    const messages = [...store.data.outbox]
      .filter((m) => (userId ? m.userId === userId : true))
      .slice(-limit)
      .reverse();
    return { messages };
  });

  router.add('POST', '/api/v1/dev/bot/press', (ctx) => {
    requireDev();
    const messageId = String(ctx.body?.messageId ?? '');
    const index = Number(ctx.body?.index ?? 0);
    if (!messageId) throw badRequest('NO_MESSAGE', 'Не передан messageId.');
    game.pressMessageButton(messageId, index);
    return { ok: true };
  });

  router.add('POST', '/api/v1/dev/bot/text', (ctx) => {
    requireDev();
    const telegramId = String(ctx.body?.telegramId ?? '');
    const text = String(ctx.body?.text ?? '');
    if (!telegramId || !text) throw badRequest('BAD_REQUEST', 'Нужны telegramId и text.');
    game.handleBotText(telegramId, text);
    return { ok: true };
  });

  router.add('POST', '/api/v1/dev/elo', (ctx) => {
    requireDev();
    const user = requireUser(ctx);
    const value = Number(ctx.body?.value);
    if (!Number.isFinite(value)) throw badRequest('BAD_VALUE', 'Не передано значение ELO.');
    return { me: game.snapshot(game.setElo(user.id, value).id).me };
  });

  router.add('POST', '/api/v1/dev/role', (ctx) => {
    requireDev();
    const user = requireUser(ctx);
    const role = String(ctx.body?.role ?? 'PLAYER') as Role;
    return { me: game.snapshot(game.setRole(user.id, user.id, role).id).me };
  });

  router.add('POST', '/api/v1/dev/demo/search', (ctx) => {
    requireDev();
    const user = requireUser(ctx);
    const mode = ctx.body?.mode === '1v1' ? '1v1' : '5v5';
    const bots = Number.isFinite(Number(ctx.body?.bots)) ? Number(ctx.body.bots) : mode === '5v5' ? 9 : 1;
    game.demoQueue(user.id, mode, bots);
    return game.snapshot(user.id);
  });

  router.add('POST', '/api/v1/dev/reset', () => {
    requireDev();
    store.data.queue = [];
    store.data.matches = [];
    store.data.outbox = [];
    for (const user of store.data.users) user.cooldownUntil = 0;
    broadcast();
    store.touch();
    return { ok: true };
  });

  // -------------------------------------------------------------- сервер

  /** Раздача фронтенда (Mini App) из dist/ — чтобы один сервис отдавал и API, и сайт. */
  function serveFrontend(req: http.IncomingMessage, res: http.ServerResponse, pathname: string): boolean {
    const distDir = process.env.FRONTEND_DIST || path.join(process.cwd(), 'dist');
    const root = path.resolve(distDir);
    let rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (!rel || rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(root, rel);
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403);
      res.end();
      return true;
    }
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      const ext = path.extname(file).slice(1).toLowerCase();
      const mime =
        ext === 'js'
          ? 'text/javascript'
          : ext === 'css'
            ? 'text/css'
            : ext === 'html'
              ? 'text/html'
              : ext === 'svg'
                ? 'image/svg+xml'
                : ext === 'png'
                  ? 'image/png'
                  : ext === 'jpg' || ext === 'jpeg'
                    ? 'image/jpeg'
                    : ext === 'webp'
                      ? 'image/webp'
                      : ext === 'gif'
                        ? 'image/gif'
                        : ext === 'woff2'
                          ? 'font/woff2'
                          : ext === 'json'
                            ? 'application/json'
                            : 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': ext === 'html' ? 'no-cache' : 'public, max-age=31536000, immutable',
      });
      res.end(fs.readFileSync(file));
      return true;
    }
    const index = path.join(root, 'index.html');
    if (fs.existsSync(index)) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(fs.readFileSync(index));
      return true;
    }
    return false;
  }

  const server = http.createServer(async (req, res) => {
    const requestId = newId('req');
    const origin = req.headers.origin;
    if (origin && devMode) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Key, Idempotency-Key');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    try {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      const matched = router.match(req.method ?? 'GET', url.pathname);
      if (!matched) {
        // Mini App: отдаём собранный фронт (SPA-fallback на index.html).
        if (req.method === 'GET' && !url.pathname.startsWith('/api/')) {
          if (serveFrontend(req, res, url.pathname)) return;
        }
        json(res, 404, errorBody(404, 'ROUTE_NOT_FOUND', 'Маршрут не найден.', requestId));
        return;
      }
      const isMultipart = String(req.headers['content-type'] ?? '').startsWith('multipart/form-data');
      const body = isMultipart ? null : await readJson(req);
      const ctx: Ctx = {
        req,
        res,
        url,
        params: matched.params,
        query: url.searchParams,
        body,
        ip: clientIp(req),
        token: extractToken(req, url),
      };
      const result = await matched.handler(ctx);
      if (res.headersSent) return;
      json(res, 200, result ?? { ok: true });
    } catch (error) {
      if (res.headersSent) return;
      if (error instanceof GameError) {
        json(res, error.status, errorBody(error.status, error.code, error.message, requestId));
        return;
      }
      if (error instanceof Error && error.message === 'BAD_JSON') {
        json(res, 400, errorBody(400, 'BAD_JSON', 'Некорректный JSON.', requestId));
        return;
      }
      if (error instanceof Error && (error.message === 'PAYLOAD_TOO_LARGE' || error.message === 'BAD_MULTIPART')) {
        json(res, 400, errorBody(400, 'BAD_UPLOAD', 'Некорректный запрос загрузки.', requestId));
        return;
      }
      console.error(`[${requestId}]`, error);
      json(res, 500, errorBody(500, 'INTERNAL_ERROR', 'Внутренняя ошибка сервера.', requestId));
    }
  });

  let running = true;
  if (botToken && botPolling) void startPolling(botToken, game, () => running);

  return {
    server,
    game,
    store,
    config,
    backups,
    listen: async (port: number) => {
      await store.init();
      game.karma.recomputeAll();
      return new Promise<number>((resolve) => {
        server.listen(port, () => {
          const address = server.address();
          resolve(typeof address === 'object' && address ? address.port : port);
        });
      });
    },
    close: () =>
      new Promise<void>((resolve) => {
        running = false;
        if (timer) clearInterval(timer);
        if (backupTimer) clearInterval(backupTimer);
        for (const sockets of clients.values()) for (const res of sockets) res.end();
        void store.close().finally(() => server.close(() => resolve()));
      }),
    tick: () => game.tick(),
  };
}

async function startPolling(botToken: string, game: Game, isRunning: () => boolean): Promise<void> {
  let offset = 0;
  while (isRunning()) {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${botToken}/getUpdates?timeout=25&offset=${offset}`,
      );
      const payload = (await res.json()) as {
        ok: boolean;
        result?: Array<{
          update_id: number;
          message?: { text?: string; from?: { id: number } };
          callback_query?: { data?: string; from?: { id: number } };
        }>;
      };
      for (const update of payload.result ?? []) {
        offset = update.update_id + 1;
        game.handleBotUpdate(update);
      }
    } catch {
      await sleep(3000);
    }
  }
}
