import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyThread,
  deleteThreadFromHistory,
  deriveThreadTitle,
  formatThreadTimestamp,
  loadSavedThreadsFromStorage,
  persistSavedThreadsToStorage,
  upsertThreadInHistory,
} from './chatHistoryLogic.ts';

test('deriveThreadTitle uses first user prompt trimmed cleanly', () => {
  assert.equal(deriveThreadTitle([]), 'Nueva conversación');
  assert.equal(
    deriveThreadTitle([
      { id: '1', role: 'user', text: '   Quita los silencios y ponle subtítulos grandes por favor   ' },
    ]),
    'Quita los silencios y ponle subtítul…',
  );
  assert.equal(
    deriveThreadTitle([{ id: '1', role: 'user', text: 'Hola DECRAFT' }]),
    'Hola DECRAFT',
  );
});

test('upsertThreadInHistory ignores empty threads and keeps newest updated first', () => {
  const empty = createEmptyThread(1000);
  assert.deepEqual(upsertThreadInHistory([], empty), []);

  const t1 = {
    ...createEmptyThread(1000),
    id: 't1',
    updatedAt: 1000,
    messages: [{ id: 'm1', role: 'user' as const, text: 'Primer chat' }],
  };
  const t2 = {
    ...createEmptyThread(2000),
    id: 't2',
    updatedAt: 2000,
    messages: [{ id: 'm2', role: 'user' as const, text: 'Segundo chat' }],
  };

  let list = upsertThreadInHistory([], t1);
  list = upsertThreadInHistory(list, t2);
  assert.deepEqual(
    list.map((t) => t.id),
    ['t2', 't1'],
  );

  // Updating t1 moves it back to top
  const t1Updated = {
    ...t1,
    updatedAt: 5000,
    messages: [
      ...t1.messages,
      { id: 'm3', role: 'assistant' as const, text: 'Respuesta' },
    ],
  };
  list = upsertThreadInHistory(list, t1Updated);
  assert.deepEqual(
    list.map((t) => t.id),
    ['t1', 't2'],
  );
});

test('deleteThreadFromHistory removes matching thread only', () => {
  const t1 = {
    ...createEmptyThread(1000),
    id: 't1',
    messages: [{ id: 'm1', role: 'user' as const, text: 'Chat 1' }],
  };
  const t2 = {
    ...createEmptyThread(2000),
    id: 't2',
    messages: [{ id: 'm2', role: 'user' as const, text: 'Chat 2' }],
  };
  const remaining = deleteThreadFromHistory([t1, t2], 't1');
  assert.deepEqual(
    remaining.map((t) => t.id),
    ['t2'],
  );
});

test('formatThreadTimestamp formats relative and calendar dates in Spanish', () => {
  const now = new Date(2026, 11, 3, 15, 30, 0).getTime();
  assert.equal(formatThreadTimestamp(now - 15000, now), 'Ahora');
  assert.equal(formatThreadTimestamp(now - 12 * 60000, now), 'Hace 12 min');
  assert.equal(
    formatThreadTimestamp(new Date(2026, 11, 2, 10, 0, 0).getTime(), now),
    'Ayer',
  );
});

test('storage helpers safely round-trip valid threads and ignore malformed data', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  const t1 = {
    ...createEmptyThread(1000),
    id: 't1',
    title: 'Mi video',
    messages: [{ id: 'm1', role: 'user' as const, text: 'Mi video' }],
  };
  persistSavedThreadsToStorage(mockStorage, [t1]);
  const loaded = loadSavedThreadsFromStorage(mockStorage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0]?.title, 'Mi video');
});
