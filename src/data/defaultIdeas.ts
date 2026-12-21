import type { FutureIdea, RightsRecord } from '../types/music';

export const DEFAULT_RIGHTS_RECORDS: RightsRecord[] = [
  {
    id: 'r_synth_engine',
    element: 'Sonidos instrumentales y percusión',
    origin: 'Síntesis matemática propia en tiempo real (Web Audio API)',
    license: 'Uso libre / Sin regalías externas',
    notes:
      'Todos los instrumentos, bajos, acordes, baterías y efectos son sintetizados localmente en tu navegador. No se utilizan muestras de terceros con copyright ni voces clonadas.',
    date: new Date().toISOString().slice(0, 10),
  },
  {
    id: 'r_patterns',
    element: 'Patrones rítmicos y progresiones iniciales',
    origin: 'Plantillas educativas y puntos de partida editables',
    license: 'Dominio compositivo / Editable libremente',
    notes:
      'Los patrones de género (merengue, bachata, dembow, etc.) son bases rítmicas genéricas editables que sirven como punto de partida para tus composiciones originales.',
    date: new Date().toISOString().slice(0, 10),
  },
  {
    id: 'r_composition',
    element: 'Melodía, arreglos y letra de la canción',
    origin: 'Creación y edición personal de Daniel',
    license: 'Obra original del usuario',
    notes:
      'Registra aquí cualquier aporte externo si en el futuro importas o grabas audio de terceros o colaboras con otros músicos.',
    date: new Date().toISOString().slice(0, 10),
  },
];

export const DEFAULT_FUTURE_IDEAS: FutureIdea[] = [
  {
    id: 'idea_1',
    title: 'Añadir automatización de filtro y volumen por compás',
    category: 'Audio',
    priority: 'Alta',
    status: 'En mente',
    notes: 'Permitir dibujar subidas suaves (risers) en transiciones de verso a coro.',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'idea_2',
    title: 'Guardar presets propios de batería y sonidos',
    category: 'Ritmos',
    priority: 'Media',
    status: 'Pendiente',
    notes: 'Crear una colección personal de kits de percusión favoritos de Daniel.',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'idea_3',
    title: 'Exportar pistas separadas (stems WAV individuales)',
    category: 'Exportación',
    priority: 'Alta',
    status: 'Pendiente',
    notes: 'Descargar melodía, acordes, bajo y batería en archivos WAV independientes.',
    createdAt: new Date().toISOString(),
  },
];
