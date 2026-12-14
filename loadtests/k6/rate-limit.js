import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:50199').replace(/\/$/, '');
const REQUESTS = Number(__ENV.REQUESTS || 340);
const PATH_TO_TEST = __ENV.PATH_TO_TEST || '/api/marketplace/listings?limit=1';
const rateLimited = new Counter('rate_limited_429');
const allowed = new Counter('rate_limit_allowed');

export const options = {
  vus: 1,
  iterations: REQUESTS,
  thresholds: { rate_limited_429: ['count>0'] },
};

export default function rateLimitProbe() {
  const response = http.get(`${BASE_URL}${PATH_TO_TEST}`, {
    headers: { Accept: 'application/json' },
  });
  if (response.status === 429) rateLimited.add(1);
  else if (response.status === 200) allowed.add(1);
  check(response, { 'not a server error': (r) => r.status < 500 });
  if (response.status === 429) {
    check(response, { 'Retry-After present': (r) => Boolean(r.headers['Retry-After'] || r.headers['retry-after']) });
  }
}
