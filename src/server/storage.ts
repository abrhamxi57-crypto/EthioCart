import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export type StorageVisibility = 'private' | 'public';

export interface StoredFileMeta {
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  visibility: StorageVisibility;
}

export interface StorageProvider {
  driverName: string;
  saveBuffer(
    bucketPrefix: string,
    originalName: string,
    mimeType: string,
    buffer: Buffer,
    visibility: StorageVisibility
  ): Promise<StoredFileMeta>;
  resolvePublicFile(storageKey: string): string | null;
}

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.glb',
  '.gltf',
  '.usdz',
]);

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'model/gltf-binary',
  'model/gltf+json',
  'model/vnd.usdz+zip',
  'application/octet-stream',
]);

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB safety cap

export function validateUntrustedAssetFile(
  originalName: string,
  mimeType: string,
  sizeBytes: number,
  buffer?: Buffer
): { valid: boolean; reason?: string; sanitizedName: string; ext: string } {
  const baseName = path.basename(originalName || 'upload.bin');
  const ext = path.extname(baseName).toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      reason: `Unsupported file extension "${ext}". Allowed: .jpg, .jpeg, .png, .webp, .glb, .gltf, .usdz`,
      sanitizedName: baseName,
      ext,
    };
  }

  if (mimeType && !ALLOWED_MIMES.has(mimeType.toLowerCase())) {
    return {
      valid: false,
      reason: `Unsupported MIME type "${mimeType}".`,
      sanitizedName: baseName,
      ext,
    };
  }

  if (sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      reason: `File size must be between 1 byte and ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.`,
      sanitizedName: baseName,
      ext,
    };
  }

  // Validate GLB binary magic header ('glTF' = 0x46546C67) when buffer is provided
  if (ext === '.glb' && buffer && buffer.length >= 4) {
    const magic = buffer.subarray(0, 4).toString('ascii');
    if (magic !== 'glTF') {
      return {
        valid: false,
        reason: 'Invalid GLB binary header: file does not match glTF 2.0 container signature.',
        sanitizedName: baseName,
        ext,
      };
    }
  }

  const stem = baseName
    .slice(0, baseName.length - ext.length)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);

  return {
    valid: true,
    sanitizedName: `${stem || 'asset'}${ext}`,
    ext,
  };
}

class LocalFilesystemStorage implements StorageProvider {
  driverName = 'local';
  private baseDir: string;

  constructor(rootDir: string) {
    this.baseDir = path.resolve(rootDir);
  }

  private confinePath(relativeKey: string): string {
    const cleaned = relativeKey.replace(/^\/+/, '');
    const resolved = path.resolve(this.baseDir, cleaned);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error('Blocked path traversal attempt outside storage boundary.');
    }
    return resolved;
  }

  async saveBuffer(
    bucketPrefix: string,
    originalName: string,
    mimeType: string,
    buffer: Buffer,
    visibility: StorageVisibility
  ): Promise<StoredFileMeta> {
    const check = validateUntrustedAssetFile(originalName, mimeType, buffer.length, buffer);
    if (!check.valid) {
      throw new Error(check.reason || 'Invalid uploaded file');
    }

    const safePrefix = bucketPrefix.replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/+|\/+$/g, '');
    const uniqueId = crypto.randomBytes(8).toString('hex');
    const storageKey = `${visibility}/${safePrefix}/${uniqueId}-${check.sanitizedName}`;
    const fullPath = this.confinePath(storageKey);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);

    const checksumSha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    return {
      storageKey,
      originalName: check.sanitizedName,
      mimeType,
      sizeBytes: buffer.length,
      checksumSha256,
      visibility,
    };
  }

  resolvePublicFile(storageKey: string): string | null {
    const normalized = storageKey.replace(/^\/+/, '');
    // Strictly confine public serving to the 'public/' namespace only
    if (!normalized.startsWith('public/')) {
      return null;
    }
    try {
      const publicRoot = path.resolve(this.baseDir, 'public');
      const resolved = path.resolve(this.baseDir, normalized);
      if (!resolved.startsWith(publicRoot + path.sep)) {
        return null;
      }
      return resolved;
    } catch {
      return null;
    }
  }
}

const storageRoot = process.env.STORAGE_LOCAL_DIR || './storage';
export const storageProvider: StorageProvider = new LocalFilesystemStorage(storageRoot);
