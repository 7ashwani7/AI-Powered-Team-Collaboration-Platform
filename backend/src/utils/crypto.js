import crypto from 'node:crypto';

export function generateRandomToken(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString('hex');
}

export function sha256Hash(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function parseDurationMs(durationStr, fallbackMs = 7 * 24 * 60 * 60 * 1000) {
  if (typeof durationStr !== 'string') return fallbackMs;
  const match = durationStr.trim().match(/^(\d+)([smhd])$/i);
  if (!match) return fallbackMs;

  const amount = Number.parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] || 1000);
}

function normalizeEncryptionKey(hexOrRawKey) {
  if (!hexOrRawKey) {
    throw new Error('INTEGRATION_ENCRYPTION_KEY is required for secret encryption');
  }
  if (/^[0-9a-f]{64}$/i.test(hexOrRawKey)) {
    return Buffer.from(hexOrRawKey, 'hex');
  }
  return crypto.createHash('sha256').update(hexOrRawKey).digest();
}

export function encryptSecret(plaintext, secretKey) {
  const key = normalizeEncryptionKey(secretKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(ciphertext, secretKey) {
  const key = normalizeEncryptionKey(secretKey);
  const parts = String(ciphertext).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
