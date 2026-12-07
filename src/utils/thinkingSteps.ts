export interface ThinkingSubStep {
  activeText: string;
  doneText: string;
}

export interface ThinkingPlan {
  step1Title: string;
  step1Status: string;
  step2Title: string;
  step2Status: string;
  step3Title: string;
  step3Status: string;
  subSteps: [ThinkingSubStep, ThinkingSubStep, ThinkingSubStep];
  step4Title: string;
  step5Title: string;
  step5Pill: string;
}

export function buildThinkingPlan(
  prompt: string,
  hasVideo: boolean,
  videoName?: string,
): ThinkingPlan {
  const lower = prompt.toLowerCase();

  const isMusicTask =
    lower.includes('música') ||
    lower.includes('musica') ||
    lower.includes('audio') ||
    lower.includes('sonido') ||
    lower.includes('canción') ||
    lower.includes('cancion');

  const isTitleTask =
    lower.includes('título') ||
    lower.includes('titulo') ||
    lower.includes('subtítulo') ||
    lower.includes('subtitulo') ||
    lower.includes('texto') ||
    lower.includes('frase');

  const isActionTask =
    isMusicTask ||
    isTitleTask ||
    lower.includes('crea') ||
    lower.includes('haz') ||
    lower.includes('agrega') ||
    lower.includes('edita') ||
    lower.includes('cambia') ||
    lower.includes('sugiere') ||
    lower.includes('video') ||
    lower.includes('dame');

  if (isMusicTask) {
    return {
      step1Title: 'Pensando',
      step1Status: 'Pensando',
      step2Title: hasVideo ? 'Leyendo ritmo del video' : 'Analizando estilo musical',
      step2Status: 'Leyendo',
      step3Title: 'Ejecutando búsqueda',
      step3Status: 'Ejecutando',
      subSteps: [
        { activeText: 'Evaluando ambiente sonoro', doneText: 'Ambiente evaluado' },
        { activeText: 'Comparando pistas ideales', doneText: 'Pistas comparadas' },
        { activeText: 'Redactando recomendaciones', doneText: 'Recomendaciones listas' },
      ],
      step4Title: 'Verificando cada opción',
      step5Title: 'Enviar respuesta',
      step5Pill: 'En vivo',
    };
  }

  if (isTitleTask) {
    return {
      step1Title: 'Pensando',
      step1Status: 'Pensando',
      step2Title: hasVideo && videoName ? `Revisando ${videoName.slice(0, 18)}` : 'Analizando temática',
      step2Status: 'Leyendo',
      step3Title: 'Ejecutando ideas de texto',
      step3Status: 'Ejecutando',
      subSteps: [
        { activeText: 'Captando idea principal', doneText: 'Idea principal lista' },
        { activeText: 'Creando títulos cortos', doneText: 'Títulos creados' },
        { activeText: 'Puliendo estilo visual', doneText: 'Estilo pulido' },
      ],
      step4Title: 'Revisando claridad',
      step5Title: 'Mostrar propuestas',
      step5Pill: 'En vivo',
    };
  }

  if (isActionTask) {
    return {
      step1Title: 'Pensando',
      step1Status: 'Pensando',
      step2Title: hasVideo ? 'Leyendo datos del proyecto' : 'Analizando solicitud',
      step2Status: 'Leyendo',
      step3Title: 'Ejecutando tarea',
      step3Status: 'Ejecutando',
      subSteps: [
        { activeText: 'Procesando instrucciones', doneText: 'Instrucciones listas' },
        { activeText: 'Preparando acciones', doneText: 'Acciones preparadas' },
        { activeText: 'Redactando respuesta', doneText: 'Respuesta redactada' },
      ],
      step4Title: 'Revisando cada detalle',
      step5Title: 'Entregar resultado',
      step5Pill: 'En vivo',
    };
  }

  return {
    step1Title: 'Pensando',
    step1Status: 'Pensando',
    step2Title: 'Analizando tu mensaje',
    step2Status: 'Leyendo',
    step3Title: 'Redactando respuesta',
    step3Status: 'Escribiendo',
    subSteps: [
      { activeText: 'Comprendiendo contexto', doneText: 'Contexto comprendido' },
      { activeText: 'Organizando ideas clave', doneText: 'Ideas organizadas' },
      { activeText: 'Ajustando tono natural', doneText: 'Tono ajustado' },
    ],
    step4Title: 'Comprobando detalles',
    step5Title: 'Enviar respuesta',
    step5Pill: 'En vivo',
  };
}
