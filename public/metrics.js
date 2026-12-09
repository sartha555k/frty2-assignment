const DAY = 86_400_000;

export function calendarDays({ start, end }) {
  const days = [];
  for (let day = Date.parse(start); day <= Date.parse(end); day += DAY) {
    days.push(new Date(day).toISOString().slice(0, 10));
  }
  return days;
}

export function summarize(records) {
  let requests = 0;
  let errors = 0;
  let costCents = 0;
  let missingCosts = 0;

  for (const record of records) {
    requests += record.requests;
    errors += record.errors;
    if (record.cost_usd === null) missingCosts++;
    else costCents += Math.round(record.cost_usd * 100);
  }

  return {
    requests,
    errors,
    errorRate: requests ? 100 * errors / requests : null,
    spend: records.length > missingCosts ? costCents / 100 : null,
    missingCosts,
  };
}

export function dailyUsage(records, days) {
  const byDay = new Map(days.map((date) => [date, []]));
  for (const record of records) byDay.get(record.date)?.push(record);

  return days.map((date) => {
    const rows = byDay.get(date);
    return { date, observed: rows.length > 0, ...summarize(rows) };
  });
}

export function largestWeeklyIncrease(records, services, days) {
  if (days.length < 14) return null;
  const recent = days.slice(-14);
  let largest = null;

  for (const service of services) {
    const rows = records.filter((row) => row.service === service && row.date >= recent[0]);
    if (new Set(rows.map((row) => row.date)).size !== 14) continue;
    const boundary = recent[7];
    const before = summarize(rows.filter((row) => row.date < boundary)).errorRate;
    const after = summarize(rows.filter((row) => row.date >= boundary)).errorRate;
    if (before === null || after === null) continue;

    const change = after - before;
    if (change >= 0.1 && (!largest || change > largest.change)) {
      largest = { service, before, after, change };
    }
  }

  return largest;
}
