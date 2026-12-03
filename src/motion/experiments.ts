// Central motion manifest. Each experiment has a stable name, trigger, timing, purpose and reduced alternative.
// Review decisions (keep / change / remove) and chosen variants are stored locally as preferences.

export type ExperimentId =
  | 'primaryButton'
  | 'mentorRequest'
  | 'submissionSuccess'
  | 'fileDrop'
  | 'filters'
  | 'calendarSlot'
  | 'navigation'
  | 'taskSettle';

export type VariantKey = 'a' | 'b';
export type ReviewState = 'unreviewed' | 'keep' | 'change' | 'remove';

export interface Experiment {
  id: ExperimentId;
  name: string;
  trigger: string;
  purpose: string;
  duration: string;
  easing: string;
  reduced: string;
  variants: Record<VariantKey, { name: string; description: string }>;
}

export const EXPERIMENTS: Experiment[] = [
  {
    id: 'primaryButton',
    name: 'Botón principal',
    trigger: 'hover, foco con teclado, toque o presión',
    purpose: 'Confirmar que el botón respondió sin mover su área de toque.',
    duration: 'retroalimentación ~150 ms',
    easing: 'ease-out / snap',
    reduced: 'Cambio inmediato de color y borde.',
    variants: {
      a: { name: 'Estela', description: 'Una franja gráfica cruza dentro del botón.' },
      b: { name: 'Sombra que salta', description: 'El botón se eleva un poco y su sombra desplazada se ajusta.' },
    },
  },
  {
    id: 'mentorRequest',
    name: 'Pedir mentoría',
    trigger: 'elegir una persona mentora',
    purpose: 'Mostrar qué persona elegiste y abrir la solicitud en su lugar.',
    duration: 'cambio de estado ~240 ms',
    easing: 'ease-out',
    reduced: 'Expansión instantánea.',
    variants: {
      a: { name: 'Órbita', description: 'Un anillo breve rodea el avatar elegido.' },
      b: { name: 'Pliegue', description: 'La tarjeta se despliega para mostrar la solicitud.' },
    },
  },
  {
    id: 'submissionSuccess',
    name: 'Envío exitoso',
    trigger: 'recibimos un envío',
    purpose: 'Celebrar con mesura y señalar dónde queda el historial.',
    duration: 'celebración < 700 ms, una sola vez',
    easing: 'ease-out',
    reduced: 'Confirmación estática con estado anunciado.',
    variants: {
      a: { name: 'Cometa', description: 'Un pequeño cometa viaja hasta el marcador del historial.' },
      b: { name: 'Sello', description: 'Un sello de confirmación se asienta en su lugar.' },
    },
  },
  {
    id: 'fileDrop',
    name: 'Zona de archivo',
    trigger: 'arrastrar un archivo encima o elegirlo',
    purpose: 'Confirmar que la zona recibirá el archivo.',
    duration: 'retroalimentación ~150 ms',
    easing: 'ease-out',
    reduced: 'Resaltado fijo.',
    variants: {
      a: { name: 'Marco flexible', description: 'El marco se flexiona levemente.' },
      b: { name: 'Barrido', description: 'Un brillo recorre el borde una vez.' },
    },
  },
  {
    id: 'filters',
    name: 'Filtros',
    trigger: 'elegir un filtro',
    purpose: 'Mantener el contexto mientras cambia la selección.',
    duration: 'cambio de estado ~240 ms',
    easing: 'ease-out',
    reduced: 'Cambio de estado instantáneo.',
    variants: {
      a: { name: 'Ficha que se desliza', description: 'La ficha activa se desliza bajo la opción elegida.' },
      b: { name: 'Relleno', description: 'Un bloque de color rellena la opción activa.' },
    },
  },
  {
    id: 'calendarSlot',
    name: 'Horario común',
    trigger: 'elegir un horario común',
    purpose: 'Unir visualmente la misma hora en ambas zonas.',
    duration: 'cambio de estado ~240 ms',
    easing: 'snap',
    reduced: 'Estado seleccionado estático.',
    variants: {
      a: { name: 'Puente', description: 'Un resaltado une ambas zonas horarias.' },
      b: { name: 'Pulso', description: 'Un pulso breve confirma la selección.' },
    },
  },
  {
    id: 'navigation',
    name: 'Navegación',
    trigger: 'cambiar de sección',
    purpose: 'Indicar dónde estás sin retrasar la navegación.',
    duration: 'cambio de estado ~240 ms',
    easing: 'ease-out',
    reduced: 'Navegación instantánea.',
    variants: {
      a: { name: 'Resaltado compartido', description: 'El resaltado se mueve entre secciones.' },
      b: { name: 'Revelado de panel', description: 'El contenido entra con un revelado breve.' },
    },
  },
  {
    id: 'taskSettle',
    name: 'Tarea completada',
    trigger: 'una tarea pasa a completada',
    purpose: 'Mostrar que la tarea se asienta en el historial; el foco va a la siguiente.',
    duration: 'cambio de estado ~240 ms',
    easing: 'ease-out',
    reduced: 'Cambio inmediato con mensaje anunciado.',
    variants: {
      a: { name: 'Asentar', description: 'La tarjeta se reduce y se asienta en «Hecho».' },
      b: { name: 'Marca', description: 'Un check se dibuja junto al título.' },
    },
  },
];

export interface ExperimentPreference {
  variant: VariantKey;
  review: ReviewState;
  note: string;
}

export type MotionIntensity = 'system' | 'calm' | 'expressive' | 'reduced';

export interface MotionPreferences {
  intensity: MotionIntensity;
  slowMotion: boolean;
  experiments: Record<ExperimentId, ExperimentPreference>;
}

export const DEFAULT_MOTION: MotionPreferences = {
  intensity: 'system',
  slowMotion: false,
  experiments: Object.fromEntries(EXPERIMENTS.map((e) => [e.id, { variant: 'a', review: 'unreviewed', note: '' }])) as Record<ExperimentId, ExperimentPreference>,
};

/** What a component should render: a variant, or 'off' when the experiment was marked remove. */
export function effectiveVariant(p: MotionPreferences, id: ExperimentId): VariantKey | 'off' {
  const e = p.experiments[id];
  return e.review === 'remove' ? 'off' : e.variant;
}
