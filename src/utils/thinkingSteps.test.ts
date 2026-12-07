import test from 'node:test';
import assert from 'node:assert/strict';
import { buildThinkingPlan } from './thinkingSteps';

test('buildThinkingPlan produces music-specific task steps', () => {
  const plan = buildThinkingPlan('Dame 3 ideas de música para mi video', true, 'clip.mp4');
  assert.equal(plan.step1Title, 'Pensando');
  assert.equal(plan.step3Status, 'Ejecutando');
  assert.equal(plan.subSteps.length, 3);
});

test('buildThinkingPlan produces title-specific task steps', () => {
  const plan = buildThinkingPlan('Sugiere un título corto', true, 'Vacaciones.mp4');
  assert.equal(plan.step1Title, 'Pensando');
  assert.ok(plan.step2Title.includes('Vacaciones'));
  assert.equal(plan.step3Title, 'Ejecutando ideas de texto');
});

test('buildThinkingPlan handles general chat prompts cleanly', () => {
  const plan = buildThinkingPlan('Hola, ¿cómo estás?', false);
  assert.equal(plan.step1Title, 'Pensando');
  assert.equal(plan.step3Status, 'Escribiendo');
});
