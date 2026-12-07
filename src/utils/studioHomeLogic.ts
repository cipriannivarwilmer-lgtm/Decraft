import type { ChatMode } from './workspaceLogic';

export type StudioNavSectionId =
  | 'new_project'
  | 'templates'
  | 'brand_kit'
  | 'thumbnails'
  | 'clips'
  | 'subtitles'
  | 'history';

export interface StudioNavItem {
  id: StudioNavSectionId;
  label: string;
  group: 'create' | 'production';
}

export interface StudioQuickCard {
  id: 'upload' | 'edit' | 'create';
  title: string;
  subtitle: string;
  prompt?: string;
}

export interface StudioSuggestionItem {
  id: string;
  verb: string;
  text: string;
  fullPrompt: string;
  category: StudioNavSectionId;
}

export const STUDIO_NAV_ITEMS: StudioNavItem[] = [
  { id: 'new_project', label: 'Nuevo proyecto', group: 'create' },
  { id: 'templates', label: 'Plantillas', group: 'create' },
  { id: 'brand_kit', label: 'Kit de marca', group: 'create' },
  { id: 'thumbnails', label: 'Miniaturas e imágenes', group: 'create' },
  { id: 'clips', label: 'Clips y formatos', group: 'production' },
  { id: 'subtitles', label: 'Subtítulos y voz', group: 'production' },
  { id: 'history', label: 'Historial de chats', group: 'production' },
];

export const STUDIO_QUICK_CARDS: StudioQuickCard[] = [
  {
    id: 'upload',
    title: 'Subir video',
    subtitle: 'Galería o video de ejemplo',
  },
  {
    id: 'edit',
    title: 'Editar',
    subtitle: 'Cortes, ritmo y subtítulos',
    prompt: 'Elimina los silencios largos y agrega subtítulos animados claros a mi video.',
  },
  {
    id: 'create',
    title: 'Crear con IA',
    subtitle: 'Miniaturas, títulos y guiones',
    prompt: 'Prepara 3 opciones de miniatura y títulos llamativos para mi próximo video.',
  },
];

export const STUDIO_SUGGESTIONS: StudioSuggestionItem[] = [
  {
    id: 'sug-1',
    verb: 'Genera',
    text: '3 opciones de miniatura llamativas con título claro para mi video',
    fullPrompt: 'Genera 3 opciones de miniatura llamativas con título claro para mi video.',
    category: 'thumbnails',
  },
  {
    id: 'sug-2',
    verb: 'Edita',
    text: 'los silencios de mi grabación y añade subtítulos dinámicos en pantalla',
    fullPrompt: 'Edita los silencios de mi grabación y añade subtítulos dinámicos en pantalla.',
    category: 'subtitles',
  },
  {
    id: 'sug-3',
    verb: 'Adapta',
    text: 'mi video horizontal a formato vertical 9:16 listo para publicar',
    fullPrompt: 'Adapta mi video horizontal a formato vertical 9:16 listo para publicar.',
    category: 'clips',
  },
  {
    id: 'sug-4',
    verb: 'Aplica',
    text: 'una plantilla de ritmo rápido con zoom suave en los puntos clave',
    fullPrompt: 'Aplica una plantilla de ritmo rápido con zoom suave en los puntos clave.',
    category: 'templates',
  },
  {
    id: 'sug-5',
    verb: 'Revisa',
    text: 'el kit de marca para mantener colores, tipografía y estilo en cada escena',
    fullPrompt: 'Usa mi kit de marca para ajustar el estilo visual y títulos del video.',
    category: 'brand_kit',
  },
];

export const STUDIO_MODE_PRESETS: { mode: ChatMode; summary: string }[] = [
  { mode: 'Automático', summary: 'Elige entre edición Montage y creación Craft' },
  { mode: 'Rápido', summary: 'Cortes ágiles y respuestas directas' },
  { mode: 'Creativo', summary: 'Ideas de miniaturas, ganchos y ritmo visual' },
  { mode: 'Detallado', summary: 'Plan paso a paso con desglose completo' },
];

export function getSuggestionsForNavSection(
  section: StudioNavSectionId,
): StudioSuggestionItem[] {
  if (section === 'new_project' || section === 'history') {
    return STUDIO_SUGGESTIONS.slice(0, 3);
  }
  const matched = STUDIO_SUGGESTIONS.filter((s) => s.category === section);
  if (matched.length === 0) return STUDIO_SUGGESTIONS.slice(0, 3);
  const rest = STUDIO_SUGGESTIONS.filter((s) => s.category !== section);
  return [...matched, ...rest].slice(0, 3);
}
