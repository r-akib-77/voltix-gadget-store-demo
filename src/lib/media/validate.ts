/**
 * Strict image upload validation.
 *
 * Never trusts `File.type` or the filename extension: the magic-byte signature
 * must match the claimed MIME type, and only JPEG/PNG/WebP are allowed. SVG and
 * every script/executable type are rejected outright (SVG can carry XSS).
 */

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_REQUEST_BYTES = 10 * 1024 * 1024;

export const ALLOWED_TYPES = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
} as const;

export type AllowedMime = keyof typeof ALLOWED_TYPES;

const BLOCKED_EXTENSIONS = new Set([
  ".svg",
  ".svgz",
  ".html",
  ".htm",
  ".js",
  ".mjs",
  ".cjs",
  ".php",
  ".exe",
  ".sh",
  ".bat",
  ".cmd",
  ".dll",
  ".so",
  ".gif",
  ".bmp",
  ".tiff",
]);

export type ValidationResult =
  | { ok: true; mime: AllowedMime; ext: string; width: number | null; height: number | null }
  | { ok: false; code: "PAYLOAD_TOO_LARGE" | "UNSUPPORTED_MEDIA_TYPE" | "BAD_REQUEST"; message: string };

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((b, i) => bytes[offset + i] === b);
}

/** Detect the real MIME type from the first bytes of the file. */
export function sniffMime(bytes: Uint8Array): AllowedMime | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  return null;
}

/** Minimal dimension reader for the three allowed formats (null if unknown). */
function readDimensions(bytes: Uint8Array, mime: AllowedMime): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    if (mime === "image/png" && bytes.length >= 24) {
      return { width: view.getUint32(16), height: view.getUint32(20) };
    }
    if (mime === "image/jpeg") {
      let offset = 2;
      while (offset + 9 < bytes.length) {
        if (bytes[offset] !== 0xff) return null;
        const marker = bytes[offset + 1];
        const length = view.getUint16(offset + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
        }
        offset += 2 + length;
      }
      return null;
    }
    if (mime === "image/webp") {
      const chunk = String.fromCharCode(...bytes.slice(12, 16));
      if (chunk === "VP8X" && bytes.length >= 30) {
        const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
        const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === "VP8 " && bytes.length >= 30) {
        return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
      }
      if (chunk === "VP8L" && bytes.length >= 25) {
        const b = bytes;
        const w = 1 + (((b[22] & 0x3f) << 8) | b[21]);
        const h = 1 + (((b[24] & 0x0f) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6));
        return { width: w, height: h };
      }
      return null;
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizeOriginalName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "upload";
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .trim()
    .slice(0, 120);
  return cleaned || "upload";
}

export function validateImage(file: File, bytes: Uint8Array): ValidationResult {
  if (file.size === 0) {
    return { ok: false, code: "BAD_REQUEST", message: "The file is empty." };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, code: "PAYLOAD_TOO_LARGE", message: "Images must be 5 MB or smaller." };
  }

  const ext = (sanitizeOriginalName(file.name).match(/\.[a-z0-9]+$/i)?.[0] ?? "").toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) {
    return { ok: false, code: "UNSUPPORTED_MEDIA_TYPE", message: `Files of type ${ext} are not allowed.` };
  }
  if (file.type && !(file.type in ALLOWED_TYPES)) {
    return { ok: false, code: "UNSUPPORTED_MEDIA_TYPE", message: `Unsupported file type: ${file.type}.` };
  }

  const sniffed = sniffMime(bytes);
  if (!sniffed) {
    return { ok: false, code: "UNSUPPORTED_MEDIA_TYPE", message: "File content is not a valid JPEG, PNG or WebP image." };
  }
  if (file.type && file.type !== sniffed) {
    return { ok: false, code: "UNSUPPORTED_MEDIA_TYPE", message: "File content does not match its declared type." };
  }
  if (ext && !(ALLOWED_TYPES[sniffed] as readonly string[]).includes(ext)) {
    return { ok: false, code: "UNSUPPORTED_MEDIA_TYPE", message: "File extension does not match its content." };
  }

  const dims = readDimensions(bytes, sniffed);
  const canonicalExt = ALLOWED_TYPES[sniffed][0];
  return { ok: true, mime: sniffed, ext: canonicalExt, width: dims?.width ?? null, height: dims?.height ?? null };
}
