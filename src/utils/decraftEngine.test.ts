import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDecraftSystemPrompt,
  createDefaultDecraftSession,
  estimateDecraftCost,
  executeDecraftTool,
  formatCredits,
} from './decraftEngine.ts';

test('estimateDecraftCost computes exact Montage bundle matching 47 credits', () => {
  const session = createDefaultDecraftSession();
  const res = estimateDecraftCost({
    actions: ['cut_silences', 'animated_subtitles', 'export_1080p'],
    plan: session.plan,
    creditsRemaining: session.creditsRemaining,
  });

  assert.equal(res.totalCredits, 47);
  assert.equal(res.remainingAfter, 1093);
  assert.equal(formatCredits(res.remainingAfter), '1,093');
  assert.equal(res.allowedInPlan, true);
  assert.equal(res.sufficientCredits, true);
});

test('estimateDecraftCost enforces Studio vs Agency/Creative plan limits', () => {
  const session = createDefaultDecraftSession();
  const dubRes = estimateDecraftCost({
    actions: ['dubbing'],
    plan: session.plan,
    creditsRemaining: session.creditsRemaining,
  });
  assert.equal(dubRes.allowedInPlan, false);
  assert.equal(dubRes.requiredPlan, 'Creative');

  const hqVideoRes = estimateDecraftCost({
    actions: ['create_video'],
    plan: session.plan,
    creditsRemaining: session.creditsRemaining,
  });
  assert.equal(hqVideoRes.allowedInPlan, false);
  assert.equal(hqVideoRes.requiredPlan, 'Agency');
});

test('buildDecraftSystemPrompt interpolates all context variables without raw placeholders', () => {
  const session = createDefaultDecraftSession();
  const prompt = buildDecraftSystemPrompt(session, {
    hasVideo: true,
    videoName: 'clip.mp4',
    durationSeconds: 30,
    aspectRatio: '16:9',
    activeText: 'Hola mundo',
  });

  assert.ok(prompt.includes('DECRAFT'));
  assert.ok(prompt.includes('Asthrologic'));
  assert.ok(prompt.includes('Plan: Studio'));
  assert.ok(prompt.includes('Créditos disponibles: 1,140'));
  assert.ok(prompt.includes('clip.mp4'));
  assert.ok(!prompt.includes('{{plan}}'));
  assert.ok(!prompt.includes('{{credits_remaining}}'));
  assert.ok(!prompt.includes('{{project_summary}}'));
});

test('executeDecraftTool updates credits on execution and leaves credits untouched on estimate_cost', () => {
  const session = createDefaultDecraftSession();
  const est = executeDecraftTool('estimate_cost', { actions: ['create_thumbnail'] }, session);
  assert.equal(est.updatedSession.creditsRemaining, 1140);
  assert.equal(est.result.totalCredits, 18);

  const exec = executeDecraftTool(
    'edit_timeline',
    { aspectRatio: '9:16', description: 'Cambiar formato vertical' },
    session,
  );
  assert.equal(exec.result.ok, true);
  assert.equal(exec.updatedSession.creditsRemaining, 1126);
  assert.deepEqual(exec.editorAction, {
    type: 'set_aspect_ratio',
    aspectRatio: '9:16',
  });
});
