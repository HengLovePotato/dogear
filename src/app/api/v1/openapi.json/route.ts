import { json } from '@/server/http/route';
import { openApiDocument } from '@/server/openapi';

export const dynamic = 'force-static';

export function GET() {
  return json(openApiDocument());
}
