import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export const createCsrfToken = (): string => randomBytes(32).toString('base64url');

export const constantTimeEqual = (left: string, right: string): boolean => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
};

export const hashPassword = async (password: string, salt?: string): Promise<{ salt: string; hash: string }> => {
  const passwordSalt = salt ?? randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, passwordSalt, 64, { N: 32768, r: 8, p: 1, maxmem: 67108864 }, (error, key) => error ? reject(error) : resolve(key));
  });
  return { salt: passwordSalt, hash: derived.toString('hex') };
};

export const verifyPassword = async (password: string, salt: string, expectedHash: string): Promise<boolean> => {
  const result = await hashPassword(password, salt);
  return constantTimeEqual(result.hash, expectedHash);
};

export const stablePointId = (value: string): string => {
  const bytes = createHash('sha256').update(value).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
