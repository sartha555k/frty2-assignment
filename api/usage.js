import rows from '../data/service-usage.json' with { type: 'json' };
import { cleanUsage, usageForService } from '../src/usage.js';

const usage = cleanUsage(rows);

export function GET(request) {
  const service = new URL(request.url).searchParams.get('service');
  const { status, body } = usageForService(usage, service);
  return Response.json(body, { status });
}
