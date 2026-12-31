import { createHash, randomBytes } from 'node:crypto';

/** 256-bit random session token for the cookie. Only its SHA-256 is stored in the database. */
export function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
