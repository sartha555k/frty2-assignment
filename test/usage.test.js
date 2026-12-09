import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { test } from 'node:test';
import { createUsageServer } from '../src/server.js';
import { cleanUsage } from '../src/usage.js';

test('cleans the source rows and reports the gap without inventing usage', () => {
  const rows = JSON.parse(readFileSync(new URL('../data/service-usage.json', import.meta.url), 'utf8'));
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

test('GET /api/usage serves the dataset and filters by service', async (context) => {
  const server = createUsageServer();
  context.after(() => new Promise((resolve) => server.close(resolve)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/usage`;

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
