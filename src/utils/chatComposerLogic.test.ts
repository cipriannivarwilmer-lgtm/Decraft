import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAttachmentPromptSummary,
  CHAT_MODELS,
  classifyAttachmentKind,
  COMPOSER_TOOLS,
  DEFAULT_CHAT_MODEL_ID,
  formatAttachmentSize,
  getChatModelById,
} from './chatComposerLogic';

test('CHAT_MODELS exposes four distinct models with valid backend mappings', () => {
  assert.equal(CHAT_MODELS.length, 4);
  const defaultModel = getChatModelById(DEFAULT_CHAT_MODEL_ID);
  assert.equal(defaultModel.label, 'Montage 2.5');
  assert.equal(defaultModel.apiModel, 'gemini-4-hydrogen');

  const fastModel = getChatModelById('montage-fast');
  assert.equal(fastModel.apiModel, 'gemini-3.1-flash-lite');

  const fallback = getChatModelById('nonexistent-id');
  assert.equal(fallback.id, DEFAULT_CHAT_MODEL_ID);
});

test('COMPOSER_TOOLS provides three interactive tool presets', () => {
  assert.equal(COMPOSER_TOOLS.length, 3);
  assert.deepEqual(
    COMPOSER_TOOLS.map((t) => t.id),
    ['ai-edit', 'quick-clean', 'select-focus'],
  );
});

test('classifyAttachmentKind separates images, PDFs, videos, and generic files', () => {
  assert.equal(classifyAttachmentKind('cloud.png', 'image/png'), 'image');
  assert.equal(classifyAttachmentKind('foto.webp', ''), 'image');
  assert.equal(classifyAttachmentKind('brief.pdf', 'application/pdf'), 'pdf');
  assert.equal(classifyAttachmentKind('guion.PDF', ''), 'pdf');
  assert.equal(classifyAttachmentKind('clip.mp4', 'video/mp4'), 'video');
  assert.equal(classifyAttachmentKind('notas.txt', 'text/plain'), 'file');
});

test('formatAttachmentSize and buildAttachmentPromptSummary format cleanly', () => {
  assert.equal(formatAttachmentSize(2400), '2 KB');
  assert.equal(formatAttachmentSize(2_500_000), '2.4 MB');
  assert.equal(
    buildAttachmentPromptSummary([
      { name: 'brief.pdf', kind: 'pdf' },
      { name: 'cloud.png', kind: 'image' },
    ]),
    '[Documento PDF adjunto: brief.pdf] [Imagen adjunto: cloud.png]',
  );
  assert.equal(buildAttachmentPromptSummary([]), '');
});
