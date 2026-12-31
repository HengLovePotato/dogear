import { vi } from 'vitest';

export interface Reply {
  status?: number;
  body?: unknown;
}

/** Stubs fetch with queued replies and records each request's method, URL and JSON body. */
export function mockFetch(...replies: Reply[]) {
  const calls: Array<{ url: string; method: string; body: any }> = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const r = replies.shift() ?? { status: 200, body: {} };
    const status = r.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(r.body ?? {}), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}
