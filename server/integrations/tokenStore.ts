import crypto from 'node:crypto';
import type { ThirdPartyProvider } from './oauthHelpers.ts';

export interface StoredIntegrationToken {
  provider: ThirdPartyProvider;
  ownerUid: string;
  accountLabel: string;
  accountId?: string;
  scopes: string[];
  accessTokenEnc: string;
  refreshTokenEnc?: string;
  expiresAt?: number; // epoch ms
  connectedAt: string;
  lastSyncedAt: string;
  lastError?: string | null;
  metadata?: Record<string, string>;
}

const MAX_RECORDS = 5000;

const globalStore = globalThis as typeof globalThis & {
  __lifeosEncKey?: Buffer;
  __lifeosIntegrationTokens?: Map<string, StoredIntegrationToken>;
};

function getEncryptionKey(): Buffer {
  const configured = process.env['INTEGRATION_ENCRYPTION_KEY']?.trim();
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured, 'utf8').digest();
  }
  if (!globalStore.__lifeosEncKey) {
    globalStore.__lifeosEncKey = crypto.randomBytes(32);
  }
  return globalStore.__lifeosEncKey;
}

function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

function decryptSecret(encoded: string): string | null {
  try {
    const parts = encoded.split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

const tokenStore = (globalStore.__lifeosIntegrationTokens ??= new Map());

function recordKey(ownerUid: string, provider: ThirdPartyProvider): string {
  return `${ownerUid}::${provider}`;
}

export function saveEncryptedToken(args: {
  ownerUid: string;
  provider: ThirdPartyProvider;
  accessToken: string;
  refreshToken?: string;
  accountLabel: string;
  accountId?: string;
  scopes: string[];
  expiresInSeconds?: number;
  metadata?: Record<string, string>;
}): void {
  const key = recordKey(args.ownerUid, args.provider);
  if (tokenStore.size >= MAX_RECORDS && !tokenStore.has(key)) {
    const oldest = tokenStore.keys().next().value;
    if (oldest) tokenStore.delete(oldest);
  }
  const now = new Date().toISOString();
  tokenStore.set(key, {
    provider: args.provider,
    ownerUid: args.ownerUid,
    accountLabel: args.accountLabel,
    accountId: args.accountId,
    scopes: args.scopes,
    accessTokenEnc: encryptSecret(args.accessToken),
    refreshTokenEnc: args.refreshToken ? encryptSecret(args.refreshToken) : undefined,
    expiresAt: args.expiresInSeconds ? Date.now() + args.expiresInSeconds * 1000 : undefined,
    connectedAt: now,
    lastSyncedAt: now,
    lastError: null,
    metadata: args.metadata,
  });
}

export function getTokenRecord(
  ownerUid: string,
  provider: ThirdPartyProvider
): StoredIntegrationToken | null {
  return tokenStore.get(recordKey(ownerUid, provider)) ?? null;
}

export function getDecryptedAccessToken(
  ownerUid: string,
  provider: ThirdPartyProvider
): { accessToken: string | null; refreshToken: string | null; expired: boolean; record: StoredIntegrationToken | null } {
  const record = getTokenRecord(ownerUid, provider);
  if (!record) {
    return { accessToken: null, refreshToken: null, expired: false, record: null };
  }
  const expired = Boolean(record.expiresAt && record.expiresAt <= Date.now());
  const accessToken = decryptSecret(record.accessTokenEnc);
  const refreshToken = record.refreshTokenEnc ? decryptSecret(record.refreshTokenEnc) : null;
  return { accessToken, refreshToken, expired, record };
}

export function markTokenSynced(ownerUid: string, provider: ThirdPartyProvider, err?: string | null): void {
  const record = getTokenRecord(ownerUid, provider);
  if (!record) return;
  record.lastSyncedAt = new Date().toISOString();
  record.lastError = err ?? null;
}

export function deleteTokenRecord(ownerUid: string, provider: ThirdPartyProvider): boolean {
  return tokenStore.delete(recordKey(ownerUid, provider));
}
