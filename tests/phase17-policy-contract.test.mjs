import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const media = fs.readFileSync(new URL('../supabase/migrations/20261105040000_universal_media_assets.sql', import.meta.url), 'utf8');
const profile = fs.readFileSync(new URL('../supabase/migrations/20261105163924_profile_media_and_account_closure.sql', import.meta.url), 'utf8');
const ai = fs.readFileSync(new URL('../docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', import.meta.url), 'utf8');

test('application Storage migrations define approved private/public buckets and owner predicates', () => {
  assert.match(media, /bos-public-media/); assert.match(media, /bos-private-documents/);
  assert.match(media, /Owners upload public listing media/); assert.match(media, /Owners upload private documents/);
  assert.match(profile, /Owners read private profile images/); assert.match(profile, /split_part\(name,'\/',1\)=\(select auth\.uid\(\)\)/);
  assert.doesNotMatch(media, /create policy[^\n]+for delete/i);
});

test('AI embeddings remain service-role-only and published-filtered', () => {
  assert.match(ai, /embedding vector\(768\)/); assert.match(ai, /enable row level security/); assert.match(ai, /revoke all on table/);
  assert.match(ai, /grant execute on function public\.search_ai_listing_embeddings\(vector\(768\)/);
  assert.match(ai, /where l\.status = 'active'/); assert.match(ai, /search_path = ''/);
});
