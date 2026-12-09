# frty2-assignment

## Run the usage API

With Node.js 22 or newer, run `npm start`. There are no dependencies to install.

- `GET http://127.0.0.1:3000/api/usage` returns the cleaned records, service options, date range, and data quality summary.
- Add `?service=payments-api` to filter the records. The service options, date range, and quality summary still describe the full dataset.

Run `npm test` to check the dataset cleanup and HTTP responses.

## Data handling

The source snapshot has 241 rows. The API serves 239 records across eight services and 30 days.

- An exact duplicate for `payments-api` on October 12 is counted once.
- Service names are trimmed and lowercased. On October 19, `Payments-API` conflicts with the canonical `payments-api` row for the same day and region. The API keeps the canonical row and excludes the conflicting one. The snapshot also has no `web-gateway` record for that day, so the API reports the gap.
- Two missing p95 latency values stay `null`. The records still contribute to request and error totals.
- The negative cost for `search` on October 9 becomes `null` in the API. The source does not say whether it is a credit or a data error.

One improvement would be to add source record IDs so an operator can trace a conflicting row and confirm which service it belongs to.
