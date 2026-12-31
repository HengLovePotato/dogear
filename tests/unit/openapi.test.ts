import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { openApiDocument } from '@/server/openapi';

const API_DIR = path.resolve('src/app/api/v1');
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return name === 'route.ts' ? [full] : [];
  });
}

describe('OpenAPI document', () => {
  const doc = openApiDocument();

  it('documents every route handler and every HTTP method it exports', () => {
    const missing: string[] = [];
    for (const file of routeFiles(API_DIR)) {
      const rel = path.relative(API_DIR, path.dirname(file)).split(path.sep).join('/');
      if (rel === 'openapi.json') continue;
      const apiPath = `/${rel}`.replace(/\[(\w+)\]/g, '{$1}');
      const source = readFileSync(file, 'utf8');
      for (const method of METHODS) {
        if (!new RegExp(`export (const|async function) ${method}\\b`).test(source)) continue;
        const item = (doc.paths as Record<string, Record<string, unknown>>)[apiPath];
        if (!item?.[method.toLowerCase()]) missing.push(`${method} ${apiPath}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('only references schemas that exist', () => {
    const refs = JSON.stringify(doc).match(/#\/components\/schemas\/(\w+)/g) ?? [];
    const names = new Set(Object.keys(doc.components.schemas));
    const dangling = [...new Set(refs.map((r) => r.split('/').pop()!))].filter(
      (n) => !names.has(n),
    );
    expect(dangling).toEqual([]);
  });

  it('generates request bodies from the Zod schemas', () => {
    const s = doc.components.schemas.LogSessionInput as { properties: Record<string, unknown> };
    expect(Object.keys(s.properties).sort()).toEqual([
      'amount',
      'date',
      'endPosition',
      'minutes',
      'note',
    ]);
    expect(doc.components.schemas.TransitionInput).toHaveProperty('oneOf');
  });
});
