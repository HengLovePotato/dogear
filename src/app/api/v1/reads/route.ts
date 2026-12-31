import { z } from 'zod';
import { READ_STATUS_VALUES } from '@/lib/schemas';
import { authed, parseQuery } from '@/server/http/route';
import { listReads } from '@/server/services/reads.service';

const Query = z.object({
  status: z
    .string()
    .default('READING,PAUSED')
    .transform((v) => v.split(','))
    .pipe(z.array(z.enum(READ_STATUS_VALUES)).min(1)),
});

export const GET = authed(async ({ req, user }) => ({
  reads: await listReads(user, parseQuery(req, Query).status),
}));
