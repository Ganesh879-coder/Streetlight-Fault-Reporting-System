import fs from 'fs';
import path from 'path';
import { config } from '../../config/index.js';

export interface StorageHealth {
  accessible: boolean;
  provider: 'local' | 'supabase';
  location: string;
  message?: string;
}

export interface StorageReadResult {
  stream?: fs.ReadStream;
  buffer?: Buffer;
}

export interface IPrivateStorageProvider {
  readonly providerName: 'local' | 'supabase';
  ensureReady(): Promise<void>;
  putObject(objectKey: string, buffer: Buffer, mimeType: string): Promise<void>;
  getObjectForStreaming(objectKey: string): Promise<StorageReadResult>;
  getObjectBuffer(objectKey: string): Promise<Buffer>;
  deleteObject(objectKey: string): Promise<void>;
  checkHealth(): Promise<StorageHealth>;
}

export function sanitizeStorageKey(key: string): string {
  const cleaned = path.basename(String(key || '').trim());
  if (!cleaned || cleaned === '.' || cleaned === '..' || cleaned !== key.trim() || cleaned.includes('..')) {
    throw new Error('Unsafe storage object key rejected');
  }
  return cleaned;
}

export class LocalPrivateStorageProvider implements IPrivateStorageProvider {
  readonly providerName = 'local' as const;

  constructor(private readonly baseDir: string = config.storage.dir) {}

  async ensureReady(): Promise<void> {
    await fs.promises.mkdir(this.baseDir, { recursive: true });
  }

  async putObject(objectKey: string, buffer: Buffer, _mimeType: string): Promise<void> {
    const safeKey = sanitizeStorageKey(objectKey);
    await this.ensureReady();
    const target = path.join(this.baseDir, safeKey);
    await fs.promises.writeFile(target, buffer);
  }

  async getObjectForStreaming(objectKey: string): Promise<StorageReadResult> {
    const safeKey = sanitizeStorageKey(objectKey);
    const target = path.join(this.baseDir, safeKey);
    await fs.promises.access(target, fs.constants.R_OK);
    return { stream: fs.createReadStream(target) };
  }

  async getObjectBuffer(objectKey: string): Promise<Buffer> {
    const safeKey = sanitizeStorageKey(objectKey);
    const target = path.join(this.baseDir, safeKey);
    return fs.promises.readFile(target);
  }

  async deleteObject(objectKey: string): Promise<void> {
    const safeKey = sanitizeStorageKey(objectKey);
    const target = path.join(this.baseDir, safeKey);
    if (fs.existsSync(target)) {
      await fs.promises.unlink(target);
    }
  }

  async checkHealth(): Promise<StorageHealth> {
    try {
      await this.ensureReady();
      await fs.promises.access(this.baseDir, fs.constants.R_OK | fs.constants.W_OK);
      return {
        accessible: true,
        provider: 'local',
        location: this.baseDir,
        message: 'Local private disk storage ready',
      };
    } catch (err) {
      return {
        accessible: false,
        provider: 'local',
        location: this.baseDir,
        message: err instanceof Error ? err.message : 'Local storage inaccessible',
      };
    }
  }
}

export interface SupabaseStorageConfig {
  url: string;
  serviceRoleKey: string;
  bucket: string;
}

export class SupabasePrivateStorageProvider implements IPrivateStorageProvider {
  readonly providerName = 'supabase' as const;

  constructor(
    private readonly supa: SupabaseStorageConfig,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Bearer ${this.supa.serviceRoleKey}`,
      apikey: this.supa.serviceRoleKey,
      ...extra,
    };
  }

  async ensureReady(): Promise<void> {
    if (!this.supa.url || !this.supa.serviceRoleKey || !this.supa.bucket) {
      throw new Error('Supabase Storage requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_STORAGE_BUCKET.');
    }
  }

  async putObject(objectKey: string, buffer: Buffer, mimeType: string): Promise<void> {
    await this.ensureReady();
    const safeKey = sanitizeStorageKey(objectKey);
    const res = await this.fetchImpl(
      `${this.supa.url}/storage/v1/object/${encodeURIComponent(this.supa.bucket)}/${encodeURIComponent(safeKey)}`,
      {
        method: 'POST',
        headers: this.authHeaders({
          'Content-Type': mimeType || 'application/octet-stream',
          'x-upsert': 'false',
        }),
        body: new Uint8Array(buffer),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) {
      throw new Error(`Supabase private storage upload failed (HTTP ${res.status})`);
    }
  }

  async getObjectBuffer(objectKey: string): Promise<Buffer> {
    await this.ensureReady();
    const safeKey = sanitizeStorageKey(objectKey);
    const res = await this.fetchImpl(
      `${this.supa.url}/storage/v1/object/authenticated/${encodeURIComponent(this.supa.bucket)}/${encodeURIComponent(safeKey)}`,
      {
        method: 'GET',
        headers: this.authHeaders(),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) {
      throw new Error(`Supabase private storage read failed (HTTP ${res.status})`);
    }
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  }

  async getObjectForStreaming(objectKey: string): Promise<StorageReadResult> {
    const buffer = await this.getObjectBuffer(objectKey);
    return { buffer };
  }

  async deleteObject(objectKey: string): Promise<void> {
    await this.ensureReady();
    const safeKey = sanitizeStorageKey(objectKey);
    const res = await this.fetchImpl(
      `${this.supa.url}/storage/v1/object/${encodeURIComponent(this.supa.bucket)}`,
      {
        method: 'DELETE',
        headers: this.authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefixes: [safeKey] }),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok && res.status !== 404) {
      throw new Error(`Supabase private storage delete failed (HTTP ${res.status})`);
    }
  }

  async checkHealth(): Promise<StorageHealth> {
    try {
      await this.ensureReady();
      const res = await this.fetchImpl(
        `${this.supa.url}/storage/v1/bucket/${encodeURIComponent(this.supa.bucket)}`,
        {
          method: 'GET',
          headers: this.authHeaders(),
          signal: AbortSignal.timeout(5000),
        }
      );
      if (!res.ok) {
        return {
          accessible: false,
          provider: 'supabase',
          location: `supabase://${this.supa.bucket}`,
          message: `Private bucket unreachable (HTTP ${res.status})`,
        };
      }
      const meta = (await res.json().catch(() => ({}))) as { public?: boolean };
      if (meta.public === true) {
        return {
          accessible: false,
          provider: 'supabase',
          location: `supabase://${this.supa.bucket}`,
          message: 'SECURITY_BLOCKED: Supabase bucket must be private (public=false)',
        };
      }
      return {
        accessible: true,
        provider: 'supabase',
        location: `supabase://${this.supa.bucket}`,
        message: 'Supabase private Storage bucket active',
      };
    } catch (err) {
      return {
        accessible: false,
        provider: 'supabase',
        location: `supabase://${this.supa.bucket}`,
        message: err instanceof Error ? err.message : 'Supabase storage unreachable',
      };
    }
  }
}

export function getPrivateStorageProvider(override?: {
  provider?: 'local' | 'supabase';
  dir?: string;
  supabaseUrl?: string;
  supabaseServiceRoleKey?: string;
  supabaseBucket?: string;
}): IPrivateStorageProvider {
  const provider = override?.provider ?? config.storage.provider;
  if (provider === 'supabase') {
    return new SupabasePrivateStorageProvider({
      url: (override?.supabaseUrl ?? config.storage.supabaseUrl).replace(/\/+$/, ''),
      serviceRoleKey: override?.supabaseServiceRoleKey ?? config.storage.supabaseServiceRoleKey,
      bucket: override?.supabaseBucket ?? config.storage.supabaseBucket,
    });
  }
  return new LocalPrivateStorageProvider(override?.dir ?? config.storage.dir);
}
