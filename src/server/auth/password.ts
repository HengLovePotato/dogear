import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * Password hashing with scrypt from Node's standard library (no native add-ons to build).
 * Default cost follows the OWASP Password Storage Cheat Sheet (N=2^17, r=8, p=1). Parameters are
 * stored with each hash, so the cost can be raised later and old hashes still verify.
 * Format: scrypt$<log2N>$<r>$<p>$<salt b64>$<hash b64>
 */
const KEY_LENGTH = 64;

function scrypt(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password.normalize('NFKC'), salt, KEY_LENGTH, options, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

function costLog2(): number {
  const fromEnv = Number(process.env.SCRYPT_COST_LOG2);
  return Number.isInteger(fromEnv) && fromEnv >= 10 && fromEnv <= 20 ? fromEnv : 17;
}

const maxmem = (log2N: number, r: number) => 128 * r * 2 ** log2N * 2;

export async function hashPassword(password: string): Promise<string> {
  const log2N = costLog2();
  const r = 8;
  const p = 1;
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, { N: 2 ** log2N, r, p, maxmem: maxmem(log2N, r) });
  return ['scrypt', log2N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, log2NRaw, rRaw, pRaw, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
  const log2N = Number(log2NRaw);
  const r = Number(rRaw);
  const p = Number(pRaw);
  if (![log2N, r, p].every(Number.isInteger)) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const key = await scrypt(password, Buffer.from(saltB64, 'base64'), {
    N: 2 ** log2N,
    r,
    p,
    maxmem: maxmem(log2N, r),
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** A real hash to compare against when the email is unknown, so timing doesn't reveal accounts. */
let dummyHash: Promise<string> | undefined;
export function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword('not-a-real-password-just-for-timing');
  return dummyHash;
}
