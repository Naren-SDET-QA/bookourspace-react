#!/usr/bin/env node
import fs from 'node:fs';
const file = process.argv[2];
if (!file) { console.error('Usage: node scripts/ai-retrieval-validate-corpus.mjs corpus.json'); process.exit(2); }
const corpus = JSON.parse(fs.readFileSync(file, 'utf8')); const cases = corpus.cases;
if (!Array.isArray(cases)) throw new Error('cases must be an array');
const categories = new Set(['hotel_stay', 'venues', 'classes', 'movies']); const languages = new Set(['en', 'te']); const ids = new Set();
for (const item of cases) {
  if (!item.id || ids.has(item.id)) throw new Error(`duplicate/missing case id: ${item.id}`); ids.add(item.id);
  if (!categories.has(item.category)) throw new Error(`invalid category for ${item.id}`);
  if (!languages.has(item.language)) throw new Error(`invalid language for ${item.id}`);
  if (typeof item.query !== 'string' || !item.query.trim()) throw new Error(`missing query for ${item.id}`);
  if (!Array.isArray(item.relevantListingIds) || item.relevantListingIds.length === 0) throw new Error(`missing labels for ${item.id}`);
  if (!Array.isArray(item.unauthorizedListingIds)) throw new Error(`missing authorization labels for ${item.id}`);
  if (!item.constraints || typeof item.constraints !== 'object') throw new Error(`missing constraints for ${item.id}`);
}
if (cases.length < 200) throw new Error(`approved corpus requires at least 200 cases; found ${cases.length}`);
for (const category of categories) if (!cases.some((item) => item.category === category)) throw new Error(`missing category ${category}`);
for (const language of languages) if (!cases.some((item) => item.language === language)) throw new Error(`missing language ${language}`);
console.log(JSON.stringify({ valid: true, cases: cases.length, categories: [...categories], languages: [...languages] }, null, 2));
