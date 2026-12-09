export function cleanUsage(rows) {
  const services = [...new Set(rows.map(({ service }) => service.trim().toLowerCase()))].sort();
  const dates = [...new Set(rows.map(({ date }) => date))].sort();
  const records = [];
  const observedServiceDays = new Set();
  const quality = {
    duplicatesRemoved: 0,
    conflictingRowsExcluded: 0,
    missingLatencyValues: 0,
    negativeCostsExcluded: 0,
    missingServiceDays: [],
  };

  // Prefer the canonical spelling if two source rows claim the same service, day, and region.
  const canonical = rows.filter(({ service }) => service === service.trim().toLowerCase());
  const variants = rows.filter(({ service }) => service !== service.trim().toLowerCase());
  const byKey = new Map();

  for (const { date, service, region, requests, errors, p95_ms, cost_usd } of [...canonical, ...variants]) {
    const record = { date, service: service.trim().toLowerCase(), region, requests, errors, p95_ms, cost_usd };
    const key = JSON.stringify([date, record.service, region]);
    const previous = byKey.get(key);
    if (previous) {
      if (JSON.stringify(previous) === JSON.stringify(record)) quality.duplicatesRemoved++;
      else quality.conflictingRowsExcluded++;
      continue;
    }
    byKey.set(key, record);
    observedServiceDays.add(JSON.stringify([date, record.service]));
    if (p95_ms === null) quality.missingLatencyValues++;
    if (cost_usd < 0) quality.negativeCostsExcluded++;
    records.push({ ...record, cost_usd: cost_usd < 0 ? null : cost_usd });
  }

  for (const date of dates) {
    for (const service of services) {
      if (!observedServiceDays.has(JSON.stringify([date, service]))) {
        quality.missingServiceDays.push({ date, service });
      }
    }
  }

  records.sort((a, b) => a.date.localeCompare(b.date) ||
    a.service.localeCompare(b.service) || a.region.localeCompare(b.region));
  return { records, services, dateRange: { start: dates[0], end: dates.at(-1) }, quality };
}

export function usageForService(usage, service) {
  if (service === null) return { status: 200, body: usage };
  if (!usage.services.includes(service)) {
    return {
      status: 400,
      body: { error: 'Unknown service.', services: usage.services },
    };
  }

  return {
    status: 200,
    body: { ...usage, records: usage.records.filter((record) => record.service === service) },
  };
}
