export type ProjectItemKind = 'document' | 'sketch' | 'note' | 'asset';

export type FolderAccent = 'amber' | 'sky' | 'rose' | 'emerald';

export type ChatMode = 'Automático' | 'Rápido' | 'Creativo' | 'Detallado';

export interface ProjectObject {
  id: string;
  name: string;
  kind: ProjectItemKind;
  color: string;
}

export interface ProjectFolder {
  id: string;
  title: string;
  accent: FolderAccent;
  items: ProjectObject[];
  updatedLabel: string;
}

export interface ChatMessageAttachment {
  id: string;
  name: string;
  kind: 'image' | 'pdf' | 'video' | 'file';
  previewUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  durationSeconds?: number;
  feedback?: 'up' | 'down' | null;
  attachments?: ChatMessageAttachment[];
  modelLabel?: string;
}

const ACCENT_CYCLE: FolderAccent[] = ['amber', 'sky', 'rose', 'emerald'];

const ITEM_COLORS: Record<ProjectItemKind, string> = {
  document: '#3B82F6',
  sketch: '#F59E0B',
  note: '#10B981',
  asset: '#EC4899',
};

export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-user-hola',
    role: 'user',
    text: 'Hola',
  },
  {
    id: 'msg-assistant-hola',
    role: 'assistant',
    text: '¡Hola! ¿En qué te puedo ayudar?',
    durationSeconds: 4,
    feedback: null,
  },
];

export const DEFAULT_FOLDER_OBJECTS: ProjectObject[] = [
  { id: 'obj-1', name: 'Boceto inicial', kind: 'sketch', color: ITEM_COLORS.sketch },
  { id: 'obj-2', name: 'Notas clave', kind: 'note', color: ITEM_COLORS.note },
  { id: 'obj-3', name: 'Documento base', kind: 'document', color: ITEM_COLORS.document },
  { id: 'obj-4', name: 'Recursos visuales', kind: 'asset', color: ITEM_COLORS.asset },
];

export function formatWorkDuration(seconds: number): string {
  const safeSeconds = Math.max(1, Math.round(seconds));
  return `Trabajó durante ${safeSeconds} s`;
}

export function createProjectFolder(
  existingProjects: ProjectFolder[],
  customTitle?: string,
): ProjectFolder {
  const nextIndex = existingProjects.length + 1;
  const trimmed = customTitle?.trim();
  const title = trimmed && trimmed.length > 0 ? trimmed : `Proyecto ${nextIndex}`;
  const accent = ACCENT_CYCLE[(nextIndex - 1) % ACCENT_CYCLE.length];

  return {
    id: `project-${nextIndex}-${Date.now()}`,
    title,
    accent,
    updatedLabel: 'Recién creado',
    items: DEFAULT_FOLDER_OBJECTS.map((item, idx) => ({
      ...item,
      id: `obj-${nextIndex}-${idx + 1}`,
    })),
  };
}

export function addObjectToProject(
  projects: ProjectFolder[],
  projectId: string,
  itemName: string,
  kind: ProjectItemKind = 'note',
): ProjectFolder[] {
  const cleanName = itemName.trim();
  if (!cleanName) {
    return projects;
  }

  return projects.map((project) => {
    if (project.id !== projectId) {
      return project;
    }

    const newItem: ProjectObject = {
      id: `obj-${project.items.length + 1}-${Date.now()}`,
      name: cleanName,
      kind,
      color: ITEM_COLORS[kind],
    };

    return {
      ...project,
      updatedLabel: 'Actualizado ahora',
      items: [...project.items, newItem],
    };
  });
}

export function removeObjectFromProject(
  projects: ProjectFolder[],
  projectId: string,
  itemId: string,
): ProjectFolder[] {
  return projects.map((project) => {
    if (project.id !== projectId) {
      return project;
    }

    return {
      ...project,
      updatedLabel: 'Actualizado ahora',
      items: project.items.filter((item) => item.id !== itemId),
    };
  });
}

export function renameProjectFolder(
  projects: ProjectFolder[],
  projectId: string,
  nextTitle: string,
): ProjectFolder[] {
  const trimmed = nextTitle.trim();
  if (!trimmed) {
    return projects;
  }

  return projects.map((project) =>
    project.id === projectId
      ? { ...project, title: trimmed, updatedLabel: 'Renombrado' }
      : project,
  );
}

export interface ChatCommandResult {
  reply: string;
  durationSeconds: number;
  nextProjects: ProjectFolder[];
  createdProjectId?: string;
  focusedProjectId?: string;
}

export function processChatCommand(
  rawInput: string,
  projects: ProjectFolder[],
  activeProjectId: string | null,
  mode: ChatMode,
): ChatCommandResult {
  const input = rawInput.trim();
  const lower = input.toLowerCase();
  const baseDuration = mode === 'Rápido' ? 1 : mode === 'Detallado' ? 3 : 2;

  if (!input) {
    return {
      reply: 'Escribe un cambio o instrucción para actualizar tu espacio de trabajo.',
      durationSeconds: 1,
      nextProjects: projects,
    };
  }

  if (
    lower.includes('nuevo proyecto') ||
    lower.includes('otra carpeta') ||
    lower.includes('crea un proyecto') ||
    lower.includes('crear proyecto') ||
    lower.includes('agrega una carpeta')
  ) {
    const newFolder = createProjectFolder(projects);
    return {
      reply: `Listo, creé "${newFolder.title}" con sus objetos iniciales en el espacio de trabajo.`,
      durationSeconds: baseDuration,
      nextProjects: [...projects, newFolder],
      createdProjectId: newFolder.id,
      focusedProjectId: newFolder.id,
    };
  }

  if (
    lower.includes('agrega') ||
    lower.includes('añade') ||
    lower.includes('guardar') ||
    lower.includes('nota') ||
    lower.includes('archivo') ||
    lower.includes('objeto')
  ) {
    const targetId = activeProjectId ?? projects[0]?.id ?? null;
    if (!targetId) {
      const newFolder = createProjectFolder(projects);
      return {
        reply: `Creé "${newFolder.title}" para guardar tu primer elemento.`,
        durationSeconds: baseDuration,
        nextProjects: [newFolder],
        createdProjectId: newFolder.id,
        focusedProjectId: newFolder.id,
      };
    }

    const kind: ProjectItemKind = lower.includes('boceto') || lower.includes('diseño')
      ? 'sketch'
      : lower.includes('doc') || lower.includes('archivo')
        ? 'document'
        : lower.includes('imagen') || lower.includes('recurso')
          ? 'asset'
          : 'note';

    const label = input.length > 28 ? `${input.slice(0, 28).trim()}…` : input;
    const nextProjects = addObjectToProject(projects, targetId, label, kind);
    const targetProject = nextProjects.find((p) => p.id === targetId);

    return {
      reply: `Agregué "${label}" dentro de ${targetProject?.title ?? 'tu carpeta'}.`,
      durationSeconds: baseDuration,
      nextProjects,
      focusedProjectId: targetId,
    };
  }

  if (lower === 'hola' || lower.startsWith('hola ')) {
    return {
      reply: '¡Hola! Puedes hacer clic en cualquier carpeta para ver sus objetos o pedirme crear un nuevo proyecto.',
      durationSeconds: 2,
      nextProjects: projects,
    };
  }

  return {
    reply: `Aplicado en modo ${mode}: "${input}". Puedes abrir cualquiera de las carpetas al lado para ver sus elementos.`,
    durationSeconds: baseDuration,
    nextProjects: projects,
  };
}
