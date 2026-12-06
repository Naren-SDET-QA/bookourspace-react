import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { LEGAL_DOCUMENTS } from '../src/lib/legalDocuments.ts';
import { registerLegalPages, renderLegalDocumentHtml } from '../src/server/legalPages.ts';

function listen(app) {
  return new Promise((resolve) => {
    const server = createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

test('legal documents cover privacy, terms, refunds, and account deletion', () => {
  assert.equal(LEGAL_DOCUMENTS.privacy.title.includes('Privacy'), true);
  assert.match(LEGAL_DOCUMENTS['account-deletion'].sections.map((s) => s.paragraphs.join(' ')).join(' '), /CLOSE/);
  assert.match(LEGAL_DOCUMENTS.privacy.sections[0].paragraphs.join(' '), /support@bookourspace\.in/);
  assert.match(LEGAL_DOCUMENTS['refund-policy'].title, /Refund/);
  assert.match(LEGAL_DOCUMENTS['refund-policy'].sections.map((s) => s.paragraphs.join(' ')).join(' '), /48 hours/);
  assert.match(LEGAL_DOCUMENTS['refund-policy'].sections.map((s) => s.paragraphs.join(' ')).join(' '), /LATE_CANCELLATION_UNDER_24H/);
  assert.match(LEGAL_DOCUMENTS['refund-policy'].sections.map((s) => s.paragraphs.join(' ')).join(' '), /discovery-only/);
  const html = renderLegalDocumentHtml(LEGAL_DOCUMENTS['account-deletion']);
  assert.equal(html.includes('<script'), false);
  assert.match(html, /Delete your BookOurSpace account/);
});

test('public legal routes return HTML without authentication', async () => {
  const app = express();
  registerLegalPages(app);
  const { server, origin } = await listen(app);
  try {
    for (const path of [
      '/privacy', '/privacy/', '/legal/privacy',
      '/terms', '/terms/', '/legal/terms',
      '/refund-policy', '/refund-policy/', '/legal/refund-policy', '/refunds',
      '/account-deletion', '/account-deletion/', '/delete-account', '/legal/account-deletion',
    ]) {
      const response = await fetch(`${origin}${path}`);
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get('content-type') || '', /text\/html/);
      assert.equal(response.headers.get('cache-control'), 'public, max-age=300', path);
      const body = await response.text();
      assert.match(body, /BookOurSpace/);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('legal HTML escapes document content instead of emitting markup', () => {
  const html = renderLegalDocumentHtml({
    id: 'privacy',
    path: '/privacy',
    title: '<script>alert(1)</script>',
    updated: '<b>today</b>',
    sections: [{ heading: '<img src=x onerror=alert(1)>', paragraphs: ['a & b < c > d "quoted"'] }],
  });
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('<img'), false);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /a &amp; b &lt; c &gt; d &quot;quoted&quot;/);
});

test('unknown legal paths fail closed with 404, never a legal document', async () => {
  const app = express();
  registerLegalPages(app);
  app.use((_req, res) => res.status(404).json({ ok: false }));
  const { server, origin } = await listen(app);
  try {
    for (const path of ['/legal/unknown', '/privacy-not-a-document', '/account-deletion/extra']) {
      const response = await fetch(`${origin}${path}`);
      assert.equal(response.status, 404, path);
      assert.equal(response.headers.get('content-type') || '', 'application/json; charset=utf-8', path);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
