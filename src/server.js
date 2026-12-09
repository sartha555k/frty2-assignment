import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { cleanUsage } from './usage.js';

const source = new URL('../data/service-usage.json', import.meta.url);
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/dashboard.css', ['dashboard.css', 'text/css']],
  ['/dashboard.js', ['dashboard.js', 'text/javascript']],
  ['/chart.js', ['chart.js', 'text/javascript']],
  ['/metrics.js', ['metrics.js', 'text/javascript']],
]);

export function createUsageServer() {
  const usage = cleanUsage(JSON.parse(readFileSync(source, 'utf8')));
  const pages = new Map([...assets].map(([path, [file, type]]) => [
    path, { body: readFileSync(new URL(`../public/${file}`, import.meta.url)), type },
  ]));

  return createServer((request, response) => {
    const send = (status, body, headers = {}) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
      response.end(JSON.stringify(body));
    };

    const url = URL.parse(request.url, 'http://localhost');
    if (!url) return send(400, { error: 'Invalid URL.' });
    const page = pages.get(url.pathname);
    if (page) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return send(405, { error: 'Use GET or HEAD.' }, { Allow: 'GET, HEAD' });
      }
      response.writeHead(200, { 'Content-Type': `${page.type}; charset=utf-8` });
      return response.end(request.method === 'HEAD' ? undefined : page.body);
    }
    if (url.pathname !== '/api/usage') return send(404, { error: 'Route not found.' });
    if (request.method !== 'GET') return send(405, { error: 'Use GET.' }, { Allow: 'GET' });

    const service = url.searchParams.get('service');
    if (service === null) return send(200, usage);
    if (!usage.services.includes(service)) {
      return send(400, { error: 'Unknown service.', services: usage.services });
    }
    return send(200, {
      ...usage,
      records: usage.records.filter((record) => record.service === service),
    });
  });
}
