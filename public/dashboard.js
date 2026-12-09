import { calendarDays, dailyUsage, largestWeeklyIncrease, summarize } from './metrics.js';

const element = (id) => document.getElementById(id);
const formatNumber = new Intl.NumberFormat('en-US');
const formatUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const formatDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const formatPeriod = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});
const percent = (value) => value === null ? '—' : `${value.toFixed(2)}%`;
const asDate = (date) => new Date(date);
const select = element('service');
let usage;
let days;
let alert;

function text(id, value) {
  element(id).textContent = value;
}

function rowWithCells(values) {
  const row = document.createElement('tr');
  for (const value of values) {
    const cell = row.insertCell();
    cell.textContent = value;
  }
  return row;
}

function renderBreakdown() {
  const ranked = usage.services.map((service) => ({
    service,
    errorRate: summarize(usage.records.filter((row) => row.service === service)).errorRate,
  })).sort((a, b) => (b.errorRate ?? -1) - (a.errorRate ?? -1));

  element('service-rows').replaceChildren(...ranked.map(({ service, errorRate }) => {
    const row = rowWithCells(['', percent(errorRate)]);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.service = service;
    button.textContent = service;
    button.setAttribute('aria-pressed', 'false');
    row.cells[0].append(button);
    return row;
  }));
}

function renderTrend(records) {
  const daily = dailyUsage(records, days);
  const peak = Math.max(0, ...daily.map((day) => day.errorRate ?? 0));
  const tick = Math.max(0.25, Math.ceil(peak) / 4);
  const lastWeek = daily.length - 7;
  element('axis').replaceChildren(...[4, 3, 2, 1, 0].map((index) => {
    const label = document.createElement('span');
    label.textContent = `${Number((index * tick).toFixed(2))}%`;
    return label;
  }));
  element('bars').replaceChildren(...daily.map((day, index) => {
    const bar = document.createElement('div');
    bar.className = 'bar';
    if (index >= lastWeek) bar.classList.add('recent');
    if (day.errorRate === null) bar.classList.add('missing');
    bar.style.setProperty('--height', `${(day.errorRate ?? 0) / (tick * 4) * 100}%`);
    const value = day.observed ? percent(day.errorRate) : 'No data';
    bar.title = `${formatDay.format(asDate(day.date))} · ${value}`;
    return bar;
  }));
  const markers = daily.filter((_, index) => index === 0 || index === daily.length - 1 ||
    (index % 7 === 0 && index < daily.length - 4));
  element('chart-dates').replaceChildren(...markers.map(({ date }) => {
    const label = document.createElement('span');
    label.textContent = formatDay.format(asDate(date));
    return label;
  }));
  element('daily-rows').replaceChildren(...daily.map((day) => rowWithCells([
    formatDay.format(asDate(day.date)),
    day.observed ? formatNumber.format(day.requests) : 'No data',
    percent(day.errorRate),
  ])));
}

function renderSelection() {
  const service = select.value;
  const records = service ? usage.records.filter((row) => row.service === service) : usage.records;
  const scope = service || 'All services';
  const result = summarize(records);
  const coverage = new Set(records.map((row) => `${row.date}:${row.service}`)).size;
  const requestNote = service
    ? `${coverage} of ${days.length} days with data`
    : `${coverage} of ${days.length * usage.services.length} service-days reported`;
  const costNote = result.missingCosts
    ? `${formatNumber.format(result.missingCosts)} cost ${result.missingCosts === 1 ? 'entry' : 'entries'} excluded`
    : 'All recorded costs included';

  text('requests', formatNumber.format(result.requests));
  text('request-note', requestNote);
  text('error-rate', percent(result.errorRate));
  text('error-note', `${formatNumber.format(result.errors)} failed requests`);
  text('spend', result.spend === null ? '—' : formatUsd.format(result.spend));
  text('spend-note', costNote);
  text('trend-scope', `${scope} · Errors as a share of requests`);
  text('filter-status', `Showing ${scope}. ${requestNote}.`);

  for (const button of element('service-rows').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.service === service));
  }
  if (alert) {
    text('investigate', service === alert.service ? 'Show all services' : `View ${alert.service}`);
  }
  renderTrend(records);
}

function renderQuality() {
  const { quality } = usage;
  const notes = [];
  if (quality.missingServiceDays.length) {
    for (const { service, date } of quality.missingServiceDays) {
      notes.push(`No ${service} record for ${formatDay.format(asDate(date))}. Totals use the available rows.`);
    }
  }
  if (quality.duplicatesRemoved) notes.push(`Exact duplicates removed: ${quality.duplicatesRemoved}.`);
  if (quality.conflictingRowsExcluded) notes.push(`Conflicting service records excluded: ${quality.conflictingRowsExcluded}.`);
  if (quality.negativeCostsExcluded) notes.push(`Negative cost entries excluded from spend: ${quality.negativeCostsExcluded}.`);
  if (quality.missingLatencyValues) notes.push(`Rows with missing latency: ${quality.missingLatencyValues}.`);
  element('quality').hidden = notes.length === 0;
  text('quality-summary', `Data notes (${notes.length})`);
  element('quality-items').replaceChildren(...notes.map((note) => {
    const item = document.createElement('li');
    item.textContent = note;
    return item;
  }));
}

function initialize() {
  days = calendarDays(usage.dateRange);
  alert = largestWeeklyIncrease(usage.records, usage.services, days);
  const { start, end } = usage.dateRange;
  text('date-range-text', formatPeriod.formatRange(asDate(start), asDate(end)));
  element('date-range').hidden = false;
  select.replaceChildren(new Option('All services', ''), ...usage.services.map((service) => new Option(service, service)));
  if (alert) {
    text('attention-title', `${alert.service} error rate rose ${alert.change.toFixed(2)} percentage points`);
    text('attention-detail', `${alert.after.toFixed(3)}% over the latest 7 days, up from ${alert.before.toFixed(3)}% the week before.`);
  }
  element('attention').hidden = !alert;
  renderBreakdown();
  renderQuality();
  renderSelection();
  element('dashboard').hidden = false;
}

async function load() {
  element('loading').hidden = false;
  element('load-error').hidden = true;
  try {
    const response = await fetch('/api/usage');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    usage = await response.json();
    initialize();
  } catch {
    element('load-error').hidden = false;
    element('retry').focus();
  } finally {
    element('loading').hidden = true;
  }
}

function setService(service) {
  select.value = select.value === service ? '' : service;
  renderSelection();
}

select.addEventListener('change', renderSelection);
element('service-rows').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-service]');
  if (button) setService(button.dataset.service);
});
element('investigate').addEventListener('click', () => setService(alert.service));
element('retry').addEventListener('click', load);
load();
