import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Safe, dependency-free document text extraction.
 *
 * Selected extractor for PDFs: the local `pdftotext` binary (poppler). It is a
 * free, local system tool — no paid API, no upload, no new npm dependency.
 * When it is absent the job fails closed with PDF_EXTRACTOR_UNAVAILABLE instead
 * of silently indexing nothing. Plain text, markdown and HTML are handled
 * natively. Images are rejected (no OCR dependency is introduced).
 */

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
export const MAX_EXTRACTED_CHARS = 200_000;
export const PDF_EXTRACTOR_COMMAND = 'pdftotext';

export interface DocumentExtractionInput {
  bytes: Buffer;
  mimeType: string;
  title?: string;
  maxChars?: number;
}

export interface ExtractedDocument {
  title: string;
  text: string;
  extractor: 'native' | 'pdftotext';
}

export type DocumentExtractionErrorCode =
  | 'DOCUMENT_TOO_LARGE'
  | 'DOCUMENT_EMPTY'
  | 'DOCUMENT_TOO_LONG'
  | 'DOCUMENT_TYPE_UNSUPPORTED'
  | 'DOCUMENT_IMAGE_OCR_NOT_CONFIGURED'
  | 'PDF_EXTRACTOR_UNAVAILABLE'
  | 'PDF_EXTRACTION_FAILED';

export class DocumentExtractionError extends Error {
  readonly code: DocumentExtractionErrorCode;

  constructor(code: DocumentExtractionErrorCode) {
    super(code);
    this.name = 'DocumentExtractionError';
    this.code = code;
  }
}

const TEXT_TYPES = new Set(['text/plain', 'text/markdown', 'text/html']);
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

let pdfDetected: boolean | undefined;

/** Cheap cached probe; never prints command output. */
export function pdfExtractorAvailable(): boolean {
  if (pdfDetected !== undefined) return pdfDetected;
  try {
    execFileSync(PDF_EXTRACTOR_COMMAND, ['-v'], { stdio: 'ignore', timeout: 4000 });
    pdfDetected = true;
  } catch {
    pdfDetected = false;
  }
  return pdfDetected;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&copy;/gi, '(c)');
}

export function htmlToText(html: string): string {
  return decodeEntities(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<\/?(p|div|br|li|h[1-6]|tr|section|article)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n');
}

function cleanText(text: string): string {
  return String(text)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractPdfText(bytes: Buffer): string {
  if (!pdfExtractorAvailable()) throw new DocumentExtractionError('PDF_EXTRACTOR_UNAVAILABLE');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bos-pdf-extract.'));
  const filePath = path.join(directory, 'document.pdf');
  try {
    fs.writeFileSync(filePath, bytes, { mode: 0o600 });
    const output = execFileSync(PDF_EXTRACTOR_COMMAND, ['-layout', '-enc', 'UTF-8', filePath, '-'], {
      encoding: 'utf8',
      timeout: 20_000,
      maxBuffer: 4 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return cleanText(output);
  } catch (error) {
    if (error instanceof DocumentExtractionError) throw error;
    throw new DocumentExtractionError('PDF_EXTRACTION_FAILED');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

export function extractDocument(input: DocumentExtractionInput): ExtractedDocument {
  const bytes = Buffer.isBuffer(input.bytes) ? input.bytes : Buffer.from(input.bytes ?? []);
  const mimeType = String(input.mimeType || '').trim().toLowerCase();
  const maxChars = Math.max(1000, Math.min(input.maxChars ?? MAX_EXTRACTED_CHARS, MAX_EXTRACTED_CHARS));
  if (bytes.length === 0) throw new DocumentExtractionError('DOCUMENT_EMPTY');
  if (bytes.length > MAX_DOCUMENT_BYTES) throw new DocumentExtractionError('DOCUMENT_TOO_LARGE');
  if (IMAGE_TYPES.has(mimeType)) throw new DocumentExtractionError('DOCUMENT_IMAGE_OCR_NOT_CONFIGURED');

  let text = '';
  let extractor: ExtractedDocument['extractor'] = 'native';
  if (mimeType === 'application/pdf') {
    if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') throw new DocumentExtractionError('PDF_EXTRACTION_FAILED');
    text = extractPdfText(bytes);
    extractor = 'pdftotext';
  } else if (TEXT_TYPES.has(mimeType)) {
    const decoded = cleanText(bytes.toString('utf8'));
    text = mimeType === 'text/html' ? cleanText(htmlToText(decoded)) : decoded;
  } else {
    throw new DocumentExtractionError('DOCUMENT_TYPE_UNSUPPORTED');
  }

  text = cleanText(text);
  if (!text) throw new DocumentExtractionError('DOCUMENT_EMPTY');
  if (text.length > maxChars) throw new DocumentExtractionError('DOCUMENT_TOO_LONG');

  const fallbackTitle = mimeType === 'text/markdown'
    ? (text.split('\n').find((line) => /^#\s+/.test(line)) || '').replace(/^#\s+/, '').slice(0, 120)
    : '';
  const title = String(input.title || fallbackTitle || text.split('\n')[0] || 'Knowledge document').slice(0, 160);
  return { title, text, extractor };
}

/** Split text into overlapping chunks with a hard cap. */
export function chunkDocumentText(text: string, maxChunks = 200, chunkSize = 1200, overlap = 150): string[] {
  const clean = cleanText(text);
  if (!clean) return [];
  const size = Math.max(200, Math.min(chunkSize, 4000));
  const step = Math.max(1, size - Math.max(0, Math.min(overlap, size - 1)));
  const chunks: string[] = [];
  for (let start = 0; start < clean.length && chunks.length < maxChunks; start += step) {
    const piece = clean.slice(start, start + size).trim();
    if (piece.length >= 20) chunks.push(piece);
  }
  return chunks;
}
