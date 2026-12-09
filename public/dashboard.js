import { calendarDays, dailyUsage, largestWeeklyIncrease, summarize } from './metrics.js';
import { createTrendChart } from './chart.js';

const element = (id) => document.getElementById(id);
const number = new Intl.NumberFormat('en-US');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const compactNumber = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const formatDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const formatPeriod = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});
const asDate = (date) => new Date(date);
const percent = (value) => value === null ? '—' : `${value.toFixed(2)}%`;
const cost = (value) => value === null ? '—' : usd.format(value);
const select = element('service');
const chartCanvas = element('chart');
const chart = createTrendChart(chartCanvas, element('chart-reading'));
const chartMetrics = {
  errorRate: { key: 'errorRate', label: 'Daily error rate', minimum: 0.025, value: percent, axis: (n) => `${Number(n.toPrecision(4))}%` },
  requests: { key: 'requests', label: 'Daily requests', minimum: 1, value: (n) => number.format(n), axis: (n) => compactNumber.format(n) },
  spend: { key: 'spend', label: 'Daily recorded spend', minimum: 0.01, value: cost, axis: (n) => `$${compactNumber.format(n)}` },
};
let usage;
let days;
let alert;
let daily;
let breakdown;
let activeMetric = 'errorRate';
let sortBy = 'errorRate';
let sortDirection = 'descending';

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
  const direction = sortDirection === 'ascending' ? 1 : -1;
  const ranked = [...breakdown].sort((a, b) => {
    const first = a[sortBy];
    const second = b[sortBy];
    if (first === null) return second === null ? 0 : 1;
    if (second === null) return -1;
    return direction * (first - second);
  });

  for (const button of element('table-sort').querySelectorAll('button')) {
    const heading = button.closest('th');
    if (button.dataset.sort === sortBy) heading.setAttribute('aria-sort', sortDirection);
    else heading.removeAttribute('aria-sort');
  }

  element('service-rows').replaceChildren(...ranked.map((item) => {
    const row = rowWithCells(['', number.format(item.requests), percent(item.errorRate), number.format(item.errors), cost(item.spend)]);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.service = item.service;
    button.textContent = item.service;
    if (item.service === alert?.service) button.classList.add('flagged');
    row.cells[0].append(button);
    return row;
  }));
  highlightSelection();
}

function highlightSelection() {
  for (const button of element('service-rows').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.service === select.value));
  }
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
    ? `${result.missingCosts} cost ${result.missingCosts === 1 ? 'entry' : 'entries'} excluded`
    : 'All recorded costs included';

  text('requests', number.format(result.requests));
  text('request-note', requestNote);
  text('error-rate', percent(result.errorRate));
  text('error-note', `${number.format(result.errors)} failed requests`);
  text('spend', cost(result.spend));
  text('spend-note', costNote);
  text('trend-scope', scope);
  text('filter-status', `Showing ${scope}. ${requestNote}.`);
  highlightSelection();
  if (alert) {
    text('investigate', service === alert.service ? 'Show all services' : `Investigate ${alert.service}`);
  }

  daily = dailyUsage(records, days);
  element('daily-rows').replaceChildren(...daily.map((day) => rowWithCells([
    formatDay.format(asDate(day.date)),
    day.observed ? number.format(day.requests) : 'No data',
    percent(day.errorRate),
    cost(day.spend),
  ])));
  chart.show(daily, chartMetrics[activeMetric]);
}

function renderQuality() {
  const { quality } = usage;
  const notes = [];
  for (const { service, date } of quality.missingServiceDays) {
    notes.push(`No ${service} record for ${formatDay.format(asDate(date))}. Totals use the available rows.`);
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

function renderAlert() {
  element('attention').hidden = !alert;
  if (!alert) return;

  text('attention-title', alert.service);
  text('attention-change', `+${alert.change.toFixed(2)}`);
  text('prior-window', formatDay.formatRange(asDate(days.at(-14)), asDate(days.at(-8))));
  text('recent-window', formatDay.formatRange(asDate(days.at(-7)), asDate(days.at(-1))));
  text('prior-rate', `${alert.before.toFixed(3)}%`);
  text('recent-rate', `${alert.after.toFixed(3)}%`);
  const max = Math.ceil(alert.after);
  element('prior-bar').style.width = `${100 * alert.before / max}%`;
  element('recent-bar').style.width = `${100 * alert.after / max}%`;
}

function initialize() {
  days = calendarDays(usage.dateRange);
  alert = largestWeeklyIncrease(usage.records, usage.services, days);
  const { start, end } = usage.dateRange;
  const dateRange = formatPeriod.formatRange(asDate(start), asDate(end));
  text('snapshot-label', `${dateRange} · ${usage.services.length} services`);
  text('service-count', 'Full-period totals across all services');
  select.replaceChildren(new Option('All services', ''), ...usage.services.map((service) => new Option(service, service)));
  breakdown = usage.services.map((service) => ({
    service, ...summarize(usage.records.filter((row) => row.service === service)),
  }));

  renderAlert();
  renderBreakdown();
  renderQuality();
  element('filter').hidden = false;
  element('dashboard').hidden = false;
  renderSelection();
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
  if (!button) return;
  setService(button.dataset.service);
  chartCanvas.focus();
});
element('investigate').addEventListener('click', () => {
  setService(alert.service);
  chartCanvas.focus();
});
element('metric-switch').addEventListener('click', (event) => {
  const control = event.target.closest('button[data-metric]');
  if (!control) return;
  activeMetric = control.dataset.metric;
  for (const button of element('metric-switch').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button === control));
  }
  chart.show(daily, chartMetrics[activeMetric]);
});
element('table-sort').addEventListener('click', (event) => {
  const control = event.target.closest('button[data-sort]');
  if (!control) return;
  const nextSort = control.dataset.sort;
  sortDirection = sortBy === nextSort && sortDirection === 'descending' ? 'ascending' : 'descending';
  sortBy = nextSort;
  renderBreakdown();
});
document.querySelector('.notes-link').addEventListener('click', () => {
  element('quality').open = true;
});
element('retry').addEventListener('click', load);
load();
