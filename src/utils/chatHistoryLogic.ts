import type { ChatMessage } from './workspaceLogic';

export interface ChatThread {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export const CHAT_HISTORY_STORAGE_KEY = 'decraft_chat_history_v1';
export const ACTIVE_THREAD_STORAGE_KEY = 'decraft_active_thread_id_v1';
const MAX_SAVED_THREADS = 40;

export function deriveThreadTitle(messages: ChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.text.trim().length > 0);
  if (!firstUser) {
    return 'Nueva conversación';
  }
  const clean = firstUser.text.trim().replace(/\s+/g, ' ');
  return clean.length > 36 ? `${clean.slice(0, 36).trim()}…` : clean;
}

export function createEmptyThread(nowMs: number = Date.now()): ChatThread {
  return {
    id: `thread-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'Nueva conversación',
    createdAt: nowMs,
    updatedAt: nowMs,
    messages: [],
  };
}

export function upsertThreadInHistory(
  existingThreads: ChatThread[],
  thread: ChatThread,
): ChatThread[] {
  if (thread.messages.length === 0) {
    return existingThreads;
  }

  const normalized: ChatThread = {
    ...thread,
    title: deriveThreadTitle(thread.messages),
  };

  const withoutCurrent = existingThreads.filter((t) => t.id !== normalized.id);
  const next = [normalized, ...withoutCurrent].sort((a, b) => b.updatedAt - a.updatedAt);
  return next.slice(0, MAX_SAVED_THREADS);
}

export function deleteThreadFromHistory(
  existingThreads: ChatThread[],
  threadId: string,
): ChatThread[] {
  return existingThreads.filter((t) => t.id !== threadId);
}

export function formatThreadTimestamp(
  timestampMs: number,
  nowMs: number = Date.now(),
): string {
  const diffMs = Math.max(0, nowMs - timestampMs);
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return 'Ahora';
  if (diffMins < 60) return `Hace ${diffMins} min`;

  const date = new Date(timestampMs);
  const now = new Date(nowMs);

  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) return 'Ayer';

  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
}

export function loadSavedThreadsFromStorage(
  storage: Pick<Storage, 'getItem'> | undefined,
): ChatThread[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(CHAT_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ChatThread =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as ChatThread).id === 'string' &&
        typeof (item as ChatThread).title === 'string' &&
        Array.isArray((item as ChatThread).messages) &&
        (item as ChatThread).messages.length > 0,
    );
  } catch {
    return [];
  }
}

export function persistSavedThreadsToStorage(
  storage: Pick<Storage, 'setItem'> | undefined,
  threads: ChatThread[],
): void {
  if (!storage) return;
  try {
    storage.setItem(CHAT_HISTORY_STORAGE_KEY, JSON.stringify(threads));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}
