import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { test } from 'node:test';
import { GET } from '../api/usage.js';
import { createUsageServer } from '../src/server.js';
import { cleanUsage } from '../src/usage.js';
import { calendarDays, dailyUsage, largestWeeklyIncrease, summarize } from '../public/metrics.js';

const rows = JSON.parse(readFileSync(new URL('../data/service-usage.json', import.meta.url), 'utf8'));

test('cleans the source rows and reports the gap without inventing usage', () => {
  const { records, services, dateRange, quality } = cleanUsage(rows);
  assert.equal(records.length, 239);
  assert.equal(services.length, 8);
  assert.deepEqual(dateRange, { start: '2026-10-01', end: '2026-10-30' });
  assert.deepEqual(quality, {
    duplicatesRemoved: 1,
    conflictingRowsExcluded: 1,
    missingLatencyValues: 2,
    negativeCostsExcluded: 1,
    missingServiceDays: [{ date: '2026-10-19', service: 'web-gateway' }],
  });
  const payment = records.find((row) => row.date === '2026-10-19' && row.service === 'payments-api');
  assert.equal(payment.requests, 95398);
  const search = records.find((row) => row.date === '2026-10-09' && row.service === 'search');
  assert.equal(search.cost_usd, null);
  assert.equal(records.filter((row) => row.p95_ms === null).length, 2);
});

test('serves the dashboard and filters API records by service', async (context) => {
  const server = createUsageServer();
  context.after(() => new Promise((resolve) => server.close(resolve)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/usage`;
  const page = await fetch(new URL('/', url));
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /Service overview/);

  const full = await fetch(url);
  assert.equal(full.status, 200);
  assert.equal((await full.json()).records.length, 239);

  const filtered = await fetch(`${url}?service=web-gateway`);
  assert.equal(filtered.status, 200);
  const { records } = await filtered.json();
  assert.equal(records.length, 29);
  assert.ok(records.every((record) => record.service === 'web-gateway'));

  const invalid = await fetch(`${url}?service=unknown`);
  assert.equal(invalid.status, 400);
  assert.equal((await invalid.json()).error, 'Unknown service.');
});

test('weights rates by requests and flags the largest increase with complete weekly coverage', () => {
  const summary = summarize([
    { requests: 200, errors: 10, cost_usd: 1.01 },
    { requests: 800, errors: 10, cost_usd: null },
  ]);
  assert.deepEqual(summary, { requests: 1000, errors: 20, errorRate: 2, spend: 1.01, missingCosts: 1 });

  const { records, services, dateRange } = cleanUsage(rows);
  const days = calendarDays(dateRange);
  const gateway = dailyUsage(records.filter((row) => row.service === 'web-gateway'), days);
  assert.equal(gateway.length, 30);
  assert.equal(gateway[18].observed, false);
  assert.equal(gateway[18].errorRate, null);
  const incompleteSpike = records.filter((row) => row.service === 'web-gateway').map((row) => (
    row.date >= '2026-10-24' ? { ...row, errors: Math.round(row.requests * 0.1) } : row
  ));
  assert.equal(largestWeeklyIncrease(incompleteSpike, ['web-gateway'], days), null);

  const alert = largestWeeklyIncrease(records, services, days);
  assert.equal(alert.service, 'search');
  assert.equal(alert.change.toFixed(2), '1.85');
});

test('Vercel usage handler serves the same data and validates the service filter', async () => {
  const url = 'https://example.com/api/usage';
  const full = GET(new Request(url));
  assert.equal(full.status, 200);
  const usage = await full.json();
  assert.deepEqual(usage, cleanUsage(rows));

  const filtered = GET(new Request(`${url}?service=search`));
  assert.equal(filtered.status, 200);
  assert.deepEqual(await filtered.json(), {
    ...usage,
    records: usage.records.filter((record) => record.service === 'search'),
  });

  const invalid = GET(new Request(`${url}?service=unknown`));
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: 'Unknown service.', services: usage.services });
});
