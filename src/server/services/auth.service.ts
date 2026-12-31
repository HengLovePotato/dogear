import { Prisma } from '@/generated/prisma/client';
import type { LoginInput, RegisterInput, UpdateProfileInput } from '@/lib/schemas';
import { getConfig } from '../config';
import { prisma } from '../db';
import { HttpError, conflict } from '../http/errors';
import { getDummyHash, hashPassword, verifyPassword } from '../auth/password';
import { clearFailures, isRateLimited, recordFailure } from '../auth/rate-limit';
import { hashToken, newSessionToken } from '../auth/tokens';
import { now } from '../clock';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  timezone: string;
  createdAt: string;
}

export interface SignedIn {
  user: PublicUser;
  token: string;
  expiresAt: Date;
}

type UserRow = { id: string; email: string; name: string; timezone: string; createdAt: Date };

export function toPublicUser(u: UserRow): PublicUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    timezone: u.timezone,
    createdAt: u.createdAt.toISOString(),
  };
}

export function isUniqueViolation(error: unknown, target?: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return false;
  }
  if (!target) return true;
  return JSON.stringify(error.meta ?? {}).includes(target);
}

async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = newSessionToken();
  const expiresAt = new Date(now().getTime() + getConfig().sessionTtlDays * 86_400_000);
  await prisma.authSession.create({ data: { id: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

export async function register(input: RegisterInput): Promise<SignedIn> {
  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.user.create({
      data: {
        email: input.email,
        name: input.name,
        passwordHash,
        timezone: input.timezone ?? 'UTC',
      },
    });
    const session = await createSession(user.id);
    return { user: toPublicUser(user), ...session };
  } catch (error) {
    if (isUniqueViolation(error, 'email')) {
      throw conflict('An account with that email already exists');
    }
    throw error;
  }
}

export async function login(input: LoginInput, clientKey: string): Promise<SignedIn> {
  const key = `${input.email}|${clientKey}`;
  if (isRateLimited(key, getConfig().authRateLimit)) {
    throw new HttpError(429, 'RATE_LIMITED', 'Too many failed sign-ins. Try again in 15 minutes.');
  }
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  // Always run one hash comparison so response time doesn't reveal whether the email exists.
  const ok = await verifyPassword(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !ok) {
    recordFailure(key);
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  }
  clearFailures(key);
  const session = await createSession(user.id);
  return { user: toPublicUser(user), ...session };
}

export async function logout(token: string | undefined): Promise<void> {
  if (!token) return;
  await prisma.authSession.deleteMany({ where: { id: hashToken(token) } });
}

/** Resolves a session cookie to its user; expired sessions are deleted on sight. */
export async function getUserBySessionToken(token: string | undefined): Promise<PublicUser | null> {
  if (!token || token.length > 200) return null;
  const session = await prisma.authSession.findUnique({
    where: { id: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() <= now().getTime()) {
    await prisma.authSession.deleteMany({ where: { id: session.id } });
    return null;
  }
  return toPublicUser(session.user);
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<PublicUser> {
  const user = await prisma.user.update({ where: { id: userId }, data: input });
  return toPublicUser(user);
}
