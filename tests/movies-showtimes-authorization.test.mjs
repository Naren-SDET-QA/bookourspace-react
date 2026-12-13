import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { registerMoviesShowtimesApi } from '../src/server/moviesShowtimesApi.ts';

/**
 * The session token lives for 12h+, so showtime authority must come from the
 * current `profiles` row rather than the signed role claim. A demoted or
 * suspended administrator must lose edit and hidden-screen access immediately.
 */

function fakePool(profileRow) {
  const queries = [];
  return {
    queries,
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('from public.profiles')) {
        return { rows: profileRow ? [profileRow] : [] };
      }
      if (sql.includes('update public.cinema_screens')) {
        return {
          rows: [{
            id: 'screen-1', cinema_title: 'E2E Cinema', screen_name: 'Screen 1',
            movie_title: 'Real Movie', show_date: '2026-12-20', showtimes: ['10:30 AM'],
            format: '2D', sound_system: 'Dolby', is_visible: true, updated_at: new Date(),
          }],
        };
      }
      return { rows: [] };
    },
  };
}

async function withApi(pool, claims, run) {
  const app = express();
  app.use(express.json());
  registerMoviesShowtimesApi(app, {
    pool,
    env: { NODE_ENV: 'test' },
    verifySession: () => claims,
  });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('a token claiming admin cannot read hidden screens when the profile is a customer', async () => {
  const pool = fakePool({ role: 'customer', account_status: 'active' });
  await withApi(pool, { userId: 'u1', role: 'admin' }, async (origin) => {
    const response = await fetch(`${origin}/api/movies/showtimes?includeHidden=1`);
    assert.equal(response.status, 200);
    const listingQuery = pool.queries.find((entry) => entry.sql.includes('from public.cinema_screens'));
    assert.ok(listingQuery, 'the listing query must run');
    assert.match(listingQuery.sql, /is_visible is true/);
  });
});

test('a suspended administrator loses hidden-screen access', async () => {
  const pool = fakePool({ role: 'admin', account_status: 'suspended' });
  await withApi(pool, { userId: 'u2', role: 'admin' }, async (origin) => {
    const response = await fetch(`${origin}/api/movies/showtimes?includeHidden=1`);
    assert.equal(response.status, 200);
    const listingQuery = pool.queries.find((entry) => entry.sql.includes('from public.cinema_screens'));
    assert.match(listingQuery.sql, /is_visible is true/);
  });
});

test('a token claiming admin cannot edit a showtime when the profile is a customer', async () => {
  const pool = fakePool({ role: 'customer', account_status: 'active' });
  await withApi(pool, { userId: 'u3', role: 'admin' }, async (origin) => {
    const response = await fetch(`${origin}/api/movies/showtimes/screen-1`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ showtimes: ['10:30 AM'], movieTitle: 'Real Movie', showDate: '2026-12-20' }),
    });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error, 'ADMIN_OR_THEATRE_OWNER_REQUIRED');
  });
});

test('an active admin from the profile may edit a showtime', async () => {
  const pool = fakePool({ role: 'admin', account_status: 'active' });
  await withApi(pool, { userId: 'u4', role: 'admin' }, async (origin) => {
    const response = await fetch(`${origin}/api/movies/showtimes/screen-1`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ showtimes: ['10:30 AM'], movieTitle: 'Real Movie', showDate: '2026-12-20' }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).ok, true);
  });
});
