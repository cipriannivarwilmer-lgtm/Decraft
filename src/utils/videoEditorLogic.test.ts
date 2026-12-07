import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialVideoWorkspace,
  deleteClipById,
  filterMediaAssets,
  formatTimecode,
  getActiveClipsAtTime,
  splitClipAtTime,
  updateTextClipContent,
  updateTextClipStyle,
} from './videoEditorLogic';

test('formatTimecode renders MM:SS cleanly', () => {
  assert.equal(formatTimecode(0), '00:00');
  assert.equal(formatTimecode(9), '00:09');
  assert.equal(formatTimecode(75), '01:15');
});

test('createInitialVideoWorkspace seeds video, audio, and text tracks', () => {
  const state = createInitialVideoWorkspace('Vacaciones.mp4', 'blob:demo', 30);
  assert.equal(state.duration, 30);
  assert.equal(state.assets.length, 4);
  assert.equal(state.clips.filter((c) => c.track === 'media').length, 1);
  assert.equal(state.clips.filter((c) => c.track === 'audio').length, 2);
  assert.equal(state.clips.filter((c) => c.track === 'text').length, 2);
});

test('filterMediaAssets filters by category correctly', () => {
  const { assets } = createInitialVideoWorkspace('Clip.mp4', 'blob:demo', 24);
  assert.equal(filterMediaAssets(assets, 'all').length, 4);
  assert.equal(filterMediaAssets(assets, 'video').length, 1);
  assert.equal(filterMediaAssets(assets, 'sound').length, 2);
  assert.equal(filterMediaAssets(assets, 'image').length, 1);
});

test('splitClipAtTime splits unlocked clip and respects locked tracks', () => {
  const { clips } = createInitialVideoWorkspace('Clip.mp4', 'blob:demo', 20);
  const locked = { media: true, audio: false, text: false };
  const blocked = splitClipAtTime(clips, 'clip-media-1', 10, locked);
  assert.equal(blocked.length, clips.length);

  const unlocked = { media: false, audio: false, text: false };
  const split = splitClipAtTime(clips, 'clip-media-1', 10, unlocked);
  assert.equal(split.length, clips.length + 1);
  const mediaClips = split.filter((c) => c.track === 'media');
  assert.equal(mediaClips[0]?.end, 10);
  assert.equal(mediaClips[1]?.start, 10);
});

test('deleteClipById deletes unlocked clip only', () => {
  const { clips } = createInitialVideoWorkspace('Clip.mp4', 'blob:demo', 20);
  const locked = { media: false, audio: false, text: true };
  assert.equal(deleteClipById(clips, 'clip-text-1', locked).length, clips.length);

  const unlocked = { media: false, audio: false, text: false };
  assert.equal(deleteClipById(clips, 'clip-text-1', unlocked).length, clips.length - 1);
});

test('updateTextClipStyle and updateTextClipContent update text clips live', () => {
  const { clips } = createInitialVideoWorkspace('Clip.mp4', 'blob:demo', 20);
  const styled = updateTextClipStyle(clips, 'clip-text-1', {
    fontSize: 40,
    color: '#EF4444',
  });
  const textClip = styled.find((c) => c.id === 'clip-text-1');
  assert.equal(textClip?.textStyle?.fontSize, 40);
  assert.equal(textClip?.textStyle?.color, '#EF4444');

  const renamed = updateTextClipContent(styled, 'clip-text-1', 'Nuevo Título');
  assert.equal(renamed.find((c) => c.id === 'clip-text-1')?.textContent, 'Nuevo Título');
});

test('getActiveClipsAtTime respects visibility toggles and playhead', () => {
  const { clips } = createInitialVideoWorkspace('Clip.mp4', 'blob:demo', 30);
  const active = getActiveClipsAtTime(clips, 2, {
    media: true,
    audio: true,
    text: false,
  });
  assert.ok(active.mediaClip);
  assert.ok(active.audioClip);
  assert.equal(active.textClip, null);
});
