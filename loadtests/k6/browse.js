import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:50200').replace(/\/$/, '');
const VUS = Number(__ENV.VUS || 100);
const DURATION = __ENV.DURATION || '15s';
const THINK_SECONDS = Number(__ENV.THINK_SECONDS || 1);
const LISTING_LIMIT = Number(__ENV.LISTING_LIMIT || 20);
const DETAIL_ID = __ENV.DETAIL_ID || 'bench-1';

const listingTrend = new Trend('listing_latency', true);
const categoryTrend = new Trend('category_latency', true);
const detailTrend = new Trend('detail_latency', true);
const errorRate = new Rate('business_error_rate');

export const options = {
  scenarios: {
    browse: {
      executor: 'constant-vus',
      vus: VUS,
      duration: DURATION,
      gracefulStop: '15s',
    },
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: __ENV.ENFORCE_THRESHOLDS === '1'
    ? { http_req_failed: ['rate<0.01'], 'http_req_duration': ['p(95)<1500'] }
    : {},
};

function record(response, trend, tag) {
  const ok = response.status === 200;
  trend.add(response.timings.duration, { endpoint: tag });
  errorRate.add(!ok, { endpoint: tag });
  check(response, { [`${tag} 200`]: () => ok });
}

export default function browse() {
  const roll = Math.random();
  if (roll < 0.50) {
    const response = http.get(`${BASE_URL}/api/marketplace/listings?limit=${LISTING_LIMIT}`, {
      tags: { endpoint: 'listings' },
      headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip' },
    });
    record(response, listingTrend, 'listings');
  } else if (roll < 0.72) {
    const response = http.get(`${BASE_URL}/api/marketplace/categories`, {
      tags: { endpoint: 'categories' },
      headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip' },
    });
    record(response, categoryTrend, 'categories');
  } else if (roll < 0.91) {
    const response = http.get(`${BASE_URL}/api/marketplace/listings/${DETAIL_ID}`, {
      tags: { endpoint: 'detail' },
      headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip' },
    });
    record(response, detailTrend, 'detail');
  } else if (roll < 0.97) {
    const response = http.get(`${BASE_URL}/api/health`, { tags: { endpoint: 'health' } });
    check(response, { 'health 200': (r) => r.status === 200 || r.status === 503 });
  } else {
    const response = http.get(`${BASE_URL}/api/login-branding`, {
      tags: { endpoint: 'branding' },
      headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip' },
    });
    record(response, listingTrend, 'branding');
  }
  if (THINK_SECONDS > 0) sleep(THINK_SECONDS);
}
