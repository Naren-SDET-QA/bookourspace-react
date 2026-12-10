import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const repoRoot = path.resolve(import.meta.dirname, '..');

/**
 * Icon-only controls have no text content, so the accessible name must come
 * from the element itself. These controls previously rendered a bare icon and
 * were announced as "button"; the visible label lives in a surrounding heading,
 * which a control's own name does not inherit.
 *
 * The assertions below read each control's JSX opening tag rather than the file
 * text, so a label in a comment, in the visible heading, or on a wrapper cannot
 * satisfy them. (The installed TypeScript 7 package ships no compiler API and
 * the suite has no DOM renderer, so a rendered accessibility-tree check would
 * need a new dependency or a browser run.)
 */
const labelledControls = [
  ['src/components/ListingDetailModal.tsx', 'Close listing details'],
  ['src/components/NotificationsCenter.tsx', 'Close notifications'],
  ['src/components/MoreCategoriesSheet.tsx', 'Close categories'],
  ['src/components/PaymentModal.tsx', 'Close payment dialog'],
  ['src/components/PostListingWizard.tsx', 'Close listing form'],
  ['src/components/SettingsScreen.tsx', 'Back'],
  ['src/components/UniversalObjectEditorModal.tsx', 'Close editor'],
  ['src/components/VoiceSearchModal.tsx', 'Close voice search'],
  ['src/components/VoiceSearchModal.tsx', 'Voice search'],
  ['src/components/SuperAppBentoHomeHub.tsx', 'Clear search'],
  ['src/components/SuperAppBentoHomeHub.tsx', 'Search by voice'],
  ['src/components/QuickBookChatAssistant.tsx', 'Ask AI'],
  ['src/components/CraftoTopServicesBar.tsx', 'Search by voice'],
  ['src/components/CraftoTopServicesBar.tsx', 'Clear search'],
  ['src/components/CraftoTopServicesBar.tsx', 'Close menu'],
  ['src/components/EditProfileScreen.tsx', 'Back to profile'],
];

/**
 * Returns every `<button …>` opening tag. Quote and brace state are tracked so
 * a `>` inside a template literal or a JSX expression does not end the tag.
 */
function buttonOpeningTags(source) {
  const tags = [];
  for (let index = 0; index < source.length; index += 1) {
    if (!source.startsWith('<button', index) || /[\w-]/.test(source[index + 7] ?? '')) continue;
    let quote = null;
    let braces = 0;
    let cursor = index + 7;
    for (; cursor < source.length; cursor += 1) {
      const char = source[cursor];
      if (quote) {
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'" || char === '`') {
        quote = char;
      } else if (char === '{') {
        braces += 1;
      } else if (char === '}') {
        braces -= 1;
      } else if (char === '>' && braces === 0) {
        break;
      }
    }
    tags.push(source.slice(index, cursor + 1));
    index = cursor;
  }
  return tags;
}

function labelledButton(file, label, expectedCount = 1) {
  const source = readFileSync(path.join(repoRoot, file), 'utf8');
  const matches = buttonOpeningTags(source).filter((tag) => {
    const attribute = tag.match(/aria-label=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/s);
    return attribute !== null && (attribute[1] ?? attribute[2] ?? attribute[3]).includes(label);
  });
  assert.equal(
    matches.length,
    expectedCount,
    `${file} must carry aria-label "${label}" on ${expectedCount} <button> element(s) (found ${matches.length})`,
  );
  return matches[0];
}

test('each icon-only control carries its accessible name on the button itself', () => {
  for (const [file, label] of labelledControls) {
    const expected = file.endsWith('CraftoTopServicesBar.tsx') && label === 'Search by voice' ? 2 : 1;
    const tag = labelledButton(file, label, expected);
    assert.match(
      tag,
      /onClick=|\btype="submit"/,
      `${file}: the element labelled "${label}" must be an interactive button`,
    );
  }
});

test('the voice toggle keeps one stable name and exposes its state', () => {
  const tag = labelledButton('src/components/VoiceSearchModal.tsx', 'Voice search');
  assert.match(
    tag,
    /aria-pressed=\{isListening\}/,
    'a toggle whose label changes cannot also report pressed/not-pressed; keep the name stable and expose the state',
  );
});
