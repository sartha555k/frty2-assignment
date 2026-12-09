# frty2-assignment

## Run the dashboard

With Node.js 22 or newer, run `npm start` and open [the dashboard](http://127.0.0.1:3000). There are no dependencies to install.

The dashboard covers the full bundled snapshot, October 1–30, 2026. Use the service dropdown or click a service in the breakdown to narrow the usage summary and daily chart.

- **Total requests** shows the traffic volume behind the rate.
- **Error rate** divides total errors by total requests, so busy days count proportionally. Open **Daily values** for exact counts and rates.
- **Recorded spend** totals available costs and shows how many entries were excluded for the selection.

The attention banner flags the service with the biggest error-rate increase of at least 0.10 percentage points. It compares the last seven calendar days in the snapshot with the previous seven and requires a record on every day in both periods.

## API

- `GET http://127.0.0.1:3000/api/usage` returns the cleaned records, service options, date range, and data quality summary.
- Add `?service=payments-api` to filter the records. The service options, date range, and quality summary still describe the full dataset.

Run `npm test` to check data cleanup, HTTP responses, and dashboard calculations.

## Data handling

The source snapshot has 241 rows. The API serves 239 records across eight services and 30 days.

- An exact duplicate for `payments-api` on October 12 is counted once.
- Service names are trimmed and lowercased. On October 19, `Payments-API` conflicts with the canonical `payments-api` row for the same day and region. The API keeps the canonical row and excludes the conflicting one. The snapshot also has no `web-gateway` record for that day, so the API reports the gap.
- Two missing p95 latency values stay `null`. The records still contribute to request and error totals.
- The negative cost for `search` on October 9 becomes `null` in the API. The source does not say whether it is a credit or a data error.

One improvement would be to add source record IDs so an operator can trace a conflicting row and confirm which service it belongs to.
