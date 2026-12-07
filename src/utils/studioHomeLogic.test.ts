import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSuggestionsForNavSection,
  STUDIO_NAV_ITEMS,
  STUDIO_QUICK_CARDS,
} from './studioHomeLogic';

test('STUDIO_NAV_ITEMS groups items cleanly into create and production', () => {
  const createItems = STUDIO_NAV_ITEMS.filter((i) => i.group === 'create');
  const prodItems = STUDIO_NAV_ITEMS.filter((i) => i.group === 'production');
  assert.ok(createItems.length >= 3);
  assert.ok(prodItems.length >= 3);
});

test('STUDIO_QUICK_CARDS includes upload plus two AI action cards', () => {
  assert.equal(STUDIO_QUICK_CARDS.length, 3);
  assert.equal(STUDIO_QUICK_CARDS[0].id, 'upload');
  assert.ok(STUDIO_QUICK_CARDS[1].prompt);
  assert.ok(STUDIO_QUICK_CARDS[2].prompt);
});

test('getSuggestionsForNavSection prioritizes selected category and always returns 3 items', () => {
  const defaultList = getSuggestionsForNavSection('new_project');
  assert.equal(defaultList.length, 3);

  const subtitleList = getSuggestionsForNavSection('subtitles');
  assert.equal(subtitleList.length, 3);
  assert.equal(subtitleList[0].category, 'subtitles');

  const templateList = getSuggestionsForNavSection('templates');
  assert.equal(templateList.length, 3);
  assert.equal(templateList[0].category, 'templates');
});
