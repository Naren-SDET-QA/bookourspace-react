import type { Express, Request, Response } from 'express';
import { LEGAL_DOCUMENTS, type LegalDocument } from '../lib/legalDocuments';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderLegalDocumentHtml(document: LegalDocument): string {
  const sections = document.sections.map((section) => {
    const paragraphs = section.paragraphs
      .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
      .join('');
    return `<section><h2>${escapeHtml(section.heading)}</h2>${paragraphs}</section>`;
  }).join('');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(document.title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
    main { max-width: 44rem; margin: 0 auto; padding: 1.5rem; }
    nav { display: flex; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.5rem; font-size: 0.9rem; }
    a { color: #3730a3; }
    h1 { font-size: 1.5rem; }
    h2 { font-size: 1.1rem; margin-top: 1.5rem; }
    p { line-height: 1.6; }
  </style>
</head>
<body>
  <main>
    <nav>
      <a href="/privacy">Privacy</a>
      <a href="/terms">Terms</a>
      <a href="/refund-policy">Refunds</a>
      <a href="/account-deletion">Delete account</a>
      <a href="/">BookOurSpace home</a>
    </nav>
    <h1>${escapeHtml(document.title)}</h1>
    <p>Last updated ${escapeHtml(document.updated)}.</p>
    ${sections}
  </main>
</body>
</html>`;
}

function send(document: LegalDocument, response: Response): void {
  response.setHeader('Cache-Control', 'public, max-age=300');
  response.status(200).type('html').send(renderLegalDocumentHtml(document));
}

export function registerLegalPages(app: Express): void {
  const routes: Array<[string[], LegalDocument]> = [
    [['/privacy', '/privacy/', '/legal/privacy'], LEGAL_DOCUMENTS.privacy],
    [['/terms', '/terms/', '/legal/terms'], LEGAL_DOCUMENTS.terms],
    [['/refund-policy', '/refund-policy/', '/legal/refund-policy', '/refunds'], LEGAL_DOCUMENTS['refund-policy']],
    [['/account-deletion', '/account-deletion/', '/delete-account', '/legal/account-deletion'], LEGAL_DOCUMENTS['account-deletion']],
  ];
  for (const [paths, document] of routes) {
    app.get(paths, (_request: Request, response: Response) => send(document, response));
  }
}
