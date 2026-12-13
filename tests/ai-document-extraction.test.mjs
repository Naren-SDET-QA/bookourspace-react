import test from 'node:test';
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import {
  DocumentExtractionError,
  chunkDocumentText,
  extractDocument,
  pdfExtractorAvailable,
} from '../src/server/ai/documentExtractor.ts';

test('plain text and markdown extraction is trimmed, capped and titled', () => {
  const plain = extractDocument({
    bytes: Buffer.from('  BookOurSpace refund policy\nRefunds follow the published terms.  '),
    mimeType: 'text/plain',
  });
  assert.equal(plain.extractor, 'native');
  assert.match(plain.text, /refund policy/);
  assert.equal(plain.text.includes('\u0000'), false);

  const markdown = extractDocument({
    bytes: Buffer.from('# Refund Policy\n\nRefunds require an authorised review.'),
    mimeType: 'text/markdown',
  });
  assert.equal(markdown.title, 'Refund Policy');

  assert.throws(
    () => extractDocument({ bytes: Buffer.from('x'.repeat(2000)), mimeType: 'text/plain', maxChars: 1000 }),
    (error) => error instanceof DocumentExtractionError && error.code === 'DOCUMENT_TOO_LONG',
  );
});

test('HTML extraction strips scripts, styles and tags', () => {
  const html = `<html><head><style>body{color:red}</style><script>alert('xss')</script></head>
    <body><h1>Support Policy</h1><p>Contact us at support@example.com.</p><script>steal()</script></body></html>`;
  const extracted = extractDocument({ bytes: Buffer.from(html), mimeType: 'text/html' });
  assert.match(extracted.text, /Support Policy/);
  assert.match(extracted.text, /support@example.com/);
  assert.equal(/algorithm|xss|color:red|steal\(\)/i.test(extracted.text), false);
});

test('unsupported, empty, image and oversized inputs fail closed with stable codes', () => {
  const code = (fn) => {
    try { fn(); return null; } catch (error) { return error.code; }
  };
  assert.equal(code(() => extractDocument({ bytes: Buffer.from('MZ'), mimeType: 'application/x-msdownload' })), 'DOCUMENT_TYPE_UNSUPPORTED');
  assert.equal(code(() => extractDocument({ bytes: Buffer.alloc(0), mimeType: 'text/plain' })), 'DOCUMENT_EMPTY');
  assert.equal(code(() => extractDocument({ bytes: Buffer.from('x'), mimeType: 'image/png' })), 'DOCUMENT_IMAGE_OCR_NOT_CONFIGURED');
  assert.equal(code(() => extractDocument({ bytes: Buffer.alloc(20 * 1024 * 1024 + 1), mimeType: 'text/plain' })), 'DOCUMENT_TOO_LARGE');
  assert.equal(code(() => extractDocument({ bytes: Buffer.from('not a pdf'), mimeType: 'application/pdf' })), 'PDF_EXTRACTION_FAILED');
});

test('PDF extraction uses the local pdftotext extractor (no paid/remote service)', (t) => {
  if (!pdfExtractorAvailable()) {
    t.skip('pdftotext (poppler) is not installed on this host; extractor fails closed');
    return;
  }
  const pdf = new jsPDF();
  pdf.setFontSize(14);
  pdf.text('BookOurSpace Rental Agreement', 10, 20);
  pdf.text('Security deposit is refundable after checkout inspection.', 10, 32);
  const bytes = Buffer.from(pdf.output('arraybuffer'));
  const extracted = extractDocument({ bytes, mimeType: 'application/pdf' });
  assert.equal(extracted.extractor, 'pdftotext');
  assert.match(extracted.text, /BookOurSpace Rental Agreement/);
  assert.match(extracted.text, /refundable after checkout inspection/i);
});

test('chunking produces bounded overlapping chunks', () => {
  const text = Array.from({ length: 80 }, (_, index) => `Sentence ${index} about refunds and bookings.`).join(' ');
  const chunks = chunkDocumentText(text, 5);
  assert.ok(chunks.length >= 3 && chunks.length <= 5, `expected 3-5 chunks, got ${chunks.length}`);
  assert.ok(chunks.every((chunk) => chunk.length <= 1200));
  assert.ok(chunks[1].length > 0);
  assert.equal(chunkDocumentText('   ').length, 0);
});
