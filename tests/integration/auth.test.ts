import { POST as loginRoute } from '@/app/api/v1/auth/login/route';
import { POST as logoutRoute } from '@/app/api/v1/auth/logout/route';
import { POST as registerRoute } from '@/app/api/v1/auth/register/route';
import { GET as booksRoute } from '@/app/api/v1/books/route';
import { GET as healthRoute } from '@/app/api/v1/health/route';
import { GET as meRoute, PATCH as patchMeRoute } from '@/app/api/v1/me/route';
import { setClock } from '@/server/clock';
import { prisma } from '@/server/db';
import { call, cookieFrom, resetDatabase, signUp } from './helpers';

beforeEach(() => resetDatabase());
afterAll(() => prisma.$disconnect());

describe('auth', () => {
  it('registers, sets an HttpOnly session cookie and stores only a token hash', async () => {
    const res = await call(registerRoute, {
      method: 'POST',
      body: {
        email: '  Reader@Example.TEST ',
        name: 'Mei',
        password: 'correct-horse-battery',
        timezone: 'Asia/Kuala_Lumpur',
      },
    });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      email: 'reader@example.test',
      timezone: 'Asia/Kuala_Lumpur',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    const setCookie = res.headers.get('set-cookie')!;
    expect(setCookie).toMatch(/^dogear_session=.+; Path=\/; HttpOnly; SameSite=Lax/);
    const token = decodeURIComponent(cookieFrom(res).split('=')[1]!);
    const stored = await prisma.authSession.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]!.id).not.toBe(token);
    expect(stored[0]!.id).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects duplicate emails, weak passwords and unknown time zones', async () => {
    const { email } = await signUp('Dup');
    const dup = await call(registerRoute, {
      method: 'POST',
      body: { email: email.toUpperCase(), name: 'Again', password: 'correct-horse-battery' },
    });
    expect(dup.status).toBe(409);
    const weak = await call(registerRoute, {
      method: 'POST',
      body: { email: 'x@example.test', name: 'X', password: 'short', timezone: 'Mars/Base' },
    });
    expect(weak.status).toBe(422);
    expect(Object.keys(weak.body.error.details.fieldErrors).sort()).toEqual([
      'password',
      'timezone',
    ]);
  });

  it('signs in with the right password only, and rate-limits repeated failures', async () => {
    const { email } = await signUp('Login');
    const ok = await call(loginRoute, {
      method: 'POST',
      body: { email, password: 'correct-horse-battery' },
    });
    expect(ok.status).toBe(200);
    expect(cookieFrom(ok)).toMatch(/^dogear_session=/);

    const wrong = () =>
      call(loginRoute, { method: 'POST', body: { email, password: 'nope-nope-nope' } });
    for (let i = 0; i < 5; i += 1) expect((await wrong()).status).toBe(401);
    expect((await wrong()).status).toBe(429);
    const unknown = await call(loginRoute, {
      method: 'POST',
      body: { email: 'ghost@example.test', password: 'whatever-123' },
    });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe('Email or password is incorrect');
  });

  it('protects API routes and logs out', async () => {
    expect((await call(booksRoute)).status).toBe(401);
    expect((await call(booksRoute, { cookie: 'dogear_session=forged' })).status).toBe(401);
    const { cookie } = await signUp();
    expect((await call(meRoute, { cookie })).status).toBe(200);
    const out = await call(logoutRoute, { method: 'POST', cookie });
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toMatch(/Max-Age=0/);
    expect((await call(meRoute, { cookie })).status).toBe(401);
  });

  it('expires sessions after the configured lifetime', async () => {
    const { cookie } = await signUp();
    setClock('2027-02-15T12:00:01Z'); // 31 days later
    expect((await call(meRoute, { cookie })).status).toBe(401);
    expect(await prisma.authSession.count()).toBe(0);
  });

  it('updates the profile and validates the time zone', async () => {
    const { cookie } = await signUp();
    const res = await call(patchMeRoute, {
      method: 'PATCH',
      cookie,
      body: { name: 'Ada L.', timezone: 'Europe/London' },
    });
    expect(res.body.user).toMatchObject({ name: 'Ada L.', timezone: 'Europe/London' });
    const bad = await call(patchMeRoute, {
      method: 'PATCH',
      cookie,
      body: { timezone: 'Nowhere' },
    });
    expect(bad.status).toBe(422);
    const empty = await call(patchMeRoute, { method: 'PATCH', cookie, body: {} });
    expect(empty.status).toBe(422);
  });

  it('rejects non-JSON bodies, broken JSON and cross-site writes', async () => {
    const { cookie } = await signUp();
    const text = await call(patchMeRoute, {
      method: 'PATCH',
      cookie,
      body: 'name=x',
      headers: { 'content-type': 'text/plain' },
    });
    expect(text.status).toBe(415);
    const broken = await call(patchMeRoute, { method: 'PATCH', cookie, body: '{"name":' });
    expect(broken.status).toBe(400);
    const cross = await call(patchMeRoute, {
      method: 'PATCH',
      cookie,
      body: { name: 'Evil' },
      headers: { origin: 'https://evil.example' },
    });
    expect(cross.status).toBe(403);
  });

  it('reports health', async () => {
    const res = await healthRoute();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });
});
