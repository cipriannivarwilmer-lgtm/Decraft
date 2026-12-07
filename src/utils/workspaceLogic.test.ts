import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addObjectToProject,
  createProjectFolder,
  formatWorkDuration,
  INITIAL_CHAT_MESSAGES,
  processChatCommand,
  removeObjectFromProject,
  renameProjectFolder,
} from './workspaceLogic';

test('formatWorkDuration formats seconds accurately', () => {
  assert.equal(formatWorkDuration(4), 'Trabajó durante 4 s');
  assert.equal(formatWorkDuration(0), 'Trabajó durante 1 s');
});

test('INITIAL_CHAT_MESSAGES matches expected starter conversation', () => {
  assert.equal(INITIAL_CHAT_MESSAGES.length, 2);
  assert.equal(INITIAL_CHAT_MESSAGES[0]?.text, 'Hola');
  assert.equal(INITIAL_CHAT_MESSAGES[1]?.text, '¡Hola! ¿En qué te puedo ayudar?');
  assert.equal(INITIAL_CHAT_MESSAGES[1]?.durationSeconds, 4);
});

test('createProjectFolder generates sequential titles and initial objects', () => {
  const first = createProjectFolder([]);
  assert.equal(first.title, 'Proyecto 1');
  assert.equal(first.items.length, 4);

  const second = createProjectFolder([first]);
  assert.equal(second.title, 'Proyecto 2');
  assert.notEqual(second.accent, first.accent);
});

test('addObjectToProject and removeObjectFromProject mutate only the target folder', () => {
  const p1 = createProjectFolder([]);
  const updated = addObjectToProject([p1], p1.id, 'Ideas visuales', 'sketch');
  assert.equal(updated[0]?.items.length, 5);
  assert.equal(updated[0]?.items[4]?.name, 'Ideas visuales');
  assert.equal(updated[0]?.items[4]?.kind, 'sketch');

  const addedId = updated[0]!.items[4]!.id;
  const afterRemove = removeObjectFromProject(updated, p1.id, addedId);
  assert.equal(afterRemove[0]?.items.length, 4);
});

test('renameProjectFolder ignores blank names and updates valid names', () => {
  const p1 = createProjectFolder([]);
  const unchanged = renameProjectFolder([p1], p1.id, '   ');
  assert.equal(unchanged[0]?.title, 'Proyecto 1');

  const renamed = renameProjectFolder([p1], p1.id, 'Diseño Web');
  assert.equal(renamed[0]?.title, 'Diseño Web');
});

test('processChatCommand creates new project or adds items based on user prompt', () => {
  const p1 = createProjectFolder([]);
  const createRes = processChatCommand('Crea un nuevo proyecto', [p1], p1.id, 'Automático');
  assert.equal(createRes.nextProjects.length, 2);
  assert.ok(createRes.createdProjectId);

  const addRes = processChatCommand('Agrega una nota de colores', [p1], p1.id, 'Rápido');
  assert.equal(addRes.nextProjects[0]?.items.length, 5);
  assert.equal(addRes.durationSeconds, 1);
});
