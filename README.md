# frty2-assignment

A morning operations dashboard for reviewing 30 days of traffic, errors, and spend across eight services. It highlights the largest weekly increase in error rate so the operations lead can decide which service to investigate first.

[Open the live dashboard](https://frty2-assignment.vercel.app/)

## Screenshots

![Desktop dashboard with daily trends, the search error-rate increase, and the service comparison table](docs/screenshots/dashboard-desktop.png)

<details>
<summary>Mobile screenshot</summary>

![Mobile dashboard with stacked metrics, the daily trend chart, and the service comparison table](docs/screenshots/dashboard-mobile.png)

</details>

## Run locally

Use Node.js 22 or newer. There are no dependencies to install.

```sh
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Using the dashboard

The bundled snapshot covers October 1–30, 2026. Pick a service from the dropdown or click one in the comparison table to filter the summary and chart. The sortable table shows all services for comparison. Switch the chart between requests, error rate, and spend. Hover, tap, or use the arrow keys to inspect a day, or open **Daily values** for exact figures.

- **Total requests** shows the traffic volume behind the rate.
- **Error rate** divides total errors by total requests, so busy days count proportionally. Open **Daily values** for exact counts and rates.
- **Recorded spend** totals available costs and shows how many entries were excluded for the selection.

The investigation panel flags the service with the biggest error-rate increase of at least 0.10 percentage points. It compares the last seven calendar days in the snapshot with the previous seven and requires a record on every day in both periods.

## API

- `GET /api/usage` returns the cleaned records, service options, date range, and data quality summary.
- `GET /api/usage?service=payments-api` filters the records. The service options, date range, and quality summary still describe the full dataset.

## Data handling

The source snapshot has 241 rows. The API serves 239 records across eight services and 30 days.

- An exact duplicate for `payments-api` on October 12 is counted once.
- Service names are trimmed and lowercased. On October 19, `Payments-API` conflicts with the canonical `payments-api` row for the same day and region. The API keeps the canonical row and excludes the conflicting one. The snapshot also has no `web-gateway` record for that day, so the API reports the gap.
- Two missing p95 latency values stay `null`. The records still contribute to request and error totals.
- The negative cost for `search` on October 9 becomes `null` in the API. The source does not say whether it is a credit or a data error.

## Verification

Run `npm test` to check data cleanup, API filtering, dashboard calculations, and the Vercel API handler. The deployed dashboard was also checked at desktop and mobile sizes, including the service filter, chart controls, and sortable comparison table.

## What I would improve

Add source record IDs so an operator can trace a conflicting row and confirm which service it belongs to.

## Design references

- Keep traffic and failures visible so a high rate can be read alongside its volume. [Grafana dashboard best practices](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/), [Google SRE monitoring](https://sre.google/sre-book/monitoring-distributed-systems/)
- Let an operator move from a trend to the affected service and compare it with other services. [Vercel Observability](https://vercel.com/docs/observability), [Datadog Service Page](https://docs.datadoghq.com/tracing/services/service_page/)
- Compare equivalent periods and show both values alongside the change. [Cloudflare Account Analytics](https://developers.cloudflare.com/analytics/account-and-zone-analytics/account-analytics/)
