import zlib from 'node:zlib';
import { newId } from './infra';

export interface BackupMeta {
  id: string;
  createdAt: number;
  size: number;
}

/**
 * Бэкапы домена: периодически снимаем gzip-снапшот всего состояния (Db) в отдельную
 * таблицу Postgres. Снапшоты переживают редеплои и доступны STAFF для скачивания (офсайт-копия).
 */
export class BackupService {
  private client: any = null;
  private clientPromise: Promise<any> | null = null;

  constructor(
    private readonly getSnapshot: () => unknown,
    private readonly options: { url: string; keep?: number; log?: (m: string) => void },
  ) {}

  private async prisma(): Promise<any | null> {
    if (this.client) return this.client;
    if (this.clientPromise) return this.clientPromise;
    this.clientPromise = (async () => {
      try {
        const generated: any = await import('./generated/prisma/client.js');
        const adapterModule: any = await import('@prisma/adapter-pg');
        const PrismaClientCtor = generated.PrismaClient ?? generated.default?.PrismaClient ?? generated.default;
        const AdapterCtor = adapterModule.PrismaPg ?? adapterModule.default;
        const url = new URL(this.options.url);
        const ssl = process.env.MYSQL_SSL === '1' || !!url.searchParams.get('sslmode');
        url.searchParams.delete('sslmode');
        const adapter = new AdapterCtor({ connectionString: url.toString(), ssl: ssl ? { rejectUnauthorized: false } : undefined });
        this.client = new PrismaClientCtor({ adapter });
        return this.client;
      } catch (error) {
        this.options.log?.(`backup prisma init failed: ${String(error)}`);
        return null;
      }
    })();
    return this.clientPromise;
  }

  async create(): Promise<BackupMeta | null> {
    const client = await this.prisma();
    if (!client) return null;
    const snapshot = JSON.stringify(this.getSnapshot());
    const payload = zlib.gzipSync(Buffer.from(snapshot, 'utf8'));
    const meta: BackupMeta = { id: newId('bk'), createdAt: Date.now(), size: payload.length };
    await client.backup.create({ data: { id: meta.id, createdAt: BigInt(meta.createdAt), size: meta.size, payload } });
    // Держим последние N снапшотов.
    const keep = this.options.keep ?? 14;
    const older = await client.backup.findMany({ orderBy: { createdAt: 'desc' }, skip: keep, select: { id: true } });
    if (older.length) await client.backup.deleteMany({ where: { id: { in: older.map((b: { id: string }) => b.id) } } });
    return meta;
  }

  async list(): Promise<BackupMeta[]> {
    const client = await this.prisma();
    if (!client) return [];
    const rows = await client.backup.findMany({ orderBy: { createdAt: 'desc' }, select: { id: true, createdAt: true, size: true } });
    return rows.map((r: { id: string; createdAt: bigint; size: number }) => ({
      id: r.id,
      createdAt: Number(r.createdAt),
      size: r.size,
    }));
  }

  async get(id: string): Promise<{ meta: BackupMeta; payload: Buffer } | null> {
    const client = await this.prisma();
    if (!client) return null;
    const row = await client.backup.findUnique({ where: { id } });
    if (!row) return null;
    return { meta: { id: row.id, createdAt: Number(row.createdAt), size: row.size }, payload: Buffer.from(row.payload) };
  }
}