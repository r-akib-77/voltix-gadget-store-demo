import { promises as fs } from "node:fs";
import path from "node:path";
import type { UploadsBucket } from "@/db/client";

export interface StoredObject {
  body: ArrayBuffer;
  contentType: string;
}

/**
 * Storage abstraction for uploaded media.
 *
 * - `r2`: Cloudflare R2 binding (`UPLOADS`). Persistent in production; this is
 *   the only durable option on Workers (no local disk).
 * - `local`: Node filesystem under `<cwd>/.data/uploads`. Persistent only on a
 *   Node/self-hosted/container runtime with a writable volume.
 *
 * Selection is automatic: R2 when bound, local FS otherwise (local dev).
 */
export interface MediaStorage {
  kind: "r2" | "local";
  put(key: string, body: ArrayBuffer, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
}

const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");

class R2Storage implements MediaStorage {
  kind = "r2" as const;
  constructor(private bucket: UploadsBucket) {}

  async put(key: string, body: ArrayBuffer, contentType: string) {
    await this.bucket.put(key, body, { httpMetadata: { contentType } });
  }

  async get(key: string): Promise<StoredObject | null> {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return {
      body: await obj.arrayBuffer(),
      contentType: obj.httpMetadata?.contentType ?? "application/octet-stream",
    };
  }

  async delete(key: string) {
    await this.bucket.delete(key);
  }
}

class LocalStorage implements MediaStorage {
  kind = "local" as const;

  private resolve(key: string): string {
    const safe = path.basename(key);
    const full = path.resolve(LOCAL_ROOT, safe);
    if (!full.startsWith(path.resolve(LOCAL_ROOT) + path.sep)) {
      throw new Error("Invalid storage key");
    }
    return full;
  }

  async put(key: string, body: ArrayBuffer) {
    const full = this.resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, Buffer.from(body));
  }

  async get(key: string): Promise<StoredObject | null> {
    try {
      const full = this.resolve(key);
      const buf = await fs.readFile(full);
      return { body: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), contentType: "" };
    } catch {
      return null;
    }
  }

  async delete(key: string) {
    try {
      await fs.unlink(this.resolve(key));
    } catch {
      /* already gone */
    }
  }
}

export function getMediaStorage(bucket: UploadsBucket | undefined): MediaStorage {
  return bucket ? new R2Storage(bucket) : new LocalStorage();
}
