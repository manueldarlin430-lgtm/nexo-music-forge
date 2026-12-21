import { useState } from 'react';
import { Play, ArrowRight, Plus, RotateCcw } from 'lucide-react';
import type {
  KeyRoot,
  ModuleId,
  MusicProject,
  ScaleType,
  TimeSignature,
} from '../types/music';
import { WORLD_GENRES } from '../data/genres';
import {
  KEY_ROOTS,
  KEY_ROOT_SPANISH,
  SCALE_DEFINITIONS,
} from '../data/theory';

interface HomeModuleProps {
  project: MusicProject;
  onUpdateProject: (updater: (prev: MusicProject) => MusicProject) => void;
  onApplyGenre: (genreId: string, replaceMelodic: boolean) => void;
  onCreateNewFromGenre: (genreId: string, title?: string, customGenre?: string) => void;
  onNavigate: (moduleId: ModuleId) => void;
  onPlayPreview: () => void;
}

export function HomeModule({
  project,
  onUpdateProject,
  onApplyGenre,
  onCreateNewFromGenre,
  onNavigate,
  onPlayPreview,
}: HomeModuleProps) {
  const [regionFilter, setRegionFilter] = useState<'todos' | 'caribe' | 'global' | 'mundo'>('todos');
  const [replaceMelodic, setReplaceMelodic] = useState(true);
  const [customGenreDraft, setCustomGenreDraft] = useState(project.customGenre || '');

  const filteredGenres = WORLD_GENRES.filter((g) => {
    if (regionFilter === 'todos') return true;
    const reg = g.region.toLowerCase();
    if (regionFilter === 'caribe') {
      return (
        reg.includes('dominicana') ||
        reg.includes('caribe') ||
        reg.includes('puerto') ||
        reg.includes('colombia') ||
        reg.includes('méxico') ||
        reg.includes('jamaica')
      );
    }
    if (regionFilter === 'global') return reg.includes('global') || reg.includes('ee. uu.');
    return (
      reg.includes('áfrica') ||
      reg.includes('sudáfrica') ||
      reg.includes('corea') ||
      reg.includes('india') ||
      reg.includes('oriente') ||
      reg.includes('españa') ||
      reg.includes('europa')
    );
  });

  const handleUseCustomGenre = () => {
    const trimmed = customGenreDraft.trim();
    if (!trimmed) return;
    onUpdateProject((prev) => ({
      ...prev,
      genreId: 'custom',
      genreLabel: trimmed,
      customGenre: trimmed,
      updatedAt: new Date().toISOString(),
    }));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-8">
      {/* Hero Header */}
      <section className="flex flex-col justify-between gap-6 border-b border-[#1F2B46] pb-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-teal-400">
            Tu estudio para crear música original · Gratis y local
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl [text-wrap:balance]">
            Configura tu canción y empieza a componer
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Elige cualquiera de los 24 estilos del mundo como punto de partida editable o escribe tu propio género. Ajusta tempo, tonalidad y compás al instante y escucha todo sintetizado en tu navegador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onPlayPreview}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 whitespace-nowrap"
          >
            <Play className="h-4 w-4 fill-current" />
            Escuchar base
          </button>
          <button
            type="button"
            onClick={() => onNavigate('composer')}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1F2B46] bg-[#141D32] px-4 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-violet-400/60 hover:text-white whitespace-nowrap"
          >
            Abrir Piano Roll
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Song Setup Form */}
      <section className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Datos de la canción</h2>
            <p className="text-xs text-slate-400">
              Todo se actualiza en tiempo real en Composer, Rhythm Engine y Exportar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onCreateNewFromGenre(project.genreId, undefined, project.customGenre)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2B46] bg-[#141D32] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-teal-400/60 hover:text-white whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo proyecto en blanco
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Título de la canción</span>
            <input
              type="text"
              value={project.title}
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  title: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="Ej: Brisa de verano"
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Subgénero</span>
            <input
              type="text"
              value={project.subgenre}
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  subgenre: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="Ej: Moderno, acústico..."
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Idioma de la letra</span>
            <select
              value={project.language}
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  language: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-teal-400"
            >
              <option value="Español">Español</option>
              <option value="Inglés">Inglés</option>
              <option value="Spanglish">Spanglish</option>
              <option value="Portugués">Portugués</option>
              <option value="Francés">Francés</option>
              <option value="Instrumental">Instrumental (sin letra)</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">BPM (tempo)</span>
            <input
              type="number"
              min={45}
              max={220}
              value={project.bpm}
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  bpm: Math.max(45, Math.min(220, Number(e.target.value) || 120)),
                  updatedAt: new Date().toISOString(),
                }))
              }
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white tabular-nums focus:border-teal-400"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Tonalidad raíz</span>
            <select
              value={project.keyRoot}
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  keyRoot: e.target.value as KeyRoot,
                  updatedAt: new Date().toISOString(),
                }))
              }
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-teal-400"
            >
              {KEY_ROOTS.map((r) => (
                <option key={r} value={r}>
                  {KEY_ROOT_SPANISH[r]}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Escala</span>
            <select
              value={project.scale}
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  scale: e.target.value as ScaleType,
                  updatedAt: new Date().toISOString(),
                }))
              }
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-teal-400"
            >
              {(Object.keys(SCALE_DEFINITIONS) as ScaleType[]).map((sk) => (
                <option key={sk} value={sk}>
                  {SCALE_DEFINITIONS[sk].name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-300">Compás</span>
              <select
                value={project.timeSignature}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    timeSignature: e.target.value as TimeSignature,
                    updatedAt: new Date().toISOString(),
                  }))
                }
                className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-2.5 py-2.5 font-mono text-sm text-white focus:border-teal-400"
              >
                <option value="4/4">4/4</option>
                <option value="3/4">3/4</option>
                <option value="6/8">6/8</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-300">Compases</span>
              <select
                value={project.bars}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    bars: Number(e.target.value),
                    updatedAt: new Date().toISOString(),
                  }))
                }
                className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-2.5 py-2.5 font-mono text-sm text-white tabular-nums focus:border-teal-400"
              >
                <option value={2}>2</option>
                <option value={4}>4</option>
                <option value={8}>8</option>
                <option value={16}>16</option>
              </select>
            </label>
          </div>

          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Ambiente / Emoción</span>
            <input
              type="text"
              value={project.mood}
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  mood: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="Ej: Alegre, nostálgico, épico, relajado..."
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400"
            />
          </label>

          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-xs font-medium text-slate-300">Tema o propósito</span>
            <input
              type="text"
              value={project.topic}
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  topic: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="Ej: Intro de video, canción de verano, historia personal..."
              className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400"
            />
          </label>
        </div>

        {/* Custom Genre Field */}
        <div className="mt-5 border-t border-[#1F2B46] pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex-1">
              <span className="mb-1.5 block text-xs font-medium text-violet-300">
                Mi propio género (escribe cualquier estilo del mundo)
              </span>
              <input
                type="text"
                value={customGenreDraft}
                onChange={(e) => setCustomGenreDraft(e.target.value)}
                placeholder="Ej: Huayno moderno, Ska japonés, Synth-merengue, Vals criollo..."
                className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-violet-400"
              />
            </label>
            <button
              type="button"
              onClick={handleUseCustomGenre}
              disabled={!customGenreDraft.trim()}
              className="inline-flex h-[42px] items-center justify-center rounded-lg bg-violet-600 px-4 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              Usar mi género
            </button>
          </div>
        </div>
      </section>

      {/* World Genre Presets Grid */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Estilos del mundo ({WORLD_GENRES.length} patrones editables)
            </h2>
            <p className="text-xs text-slate-400">
              Al elegir un estilo se actualiza el ritmo, BPM, tonalidad y compás del proyecto actual.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={replaceMelodic}
                onChange={(e) => setReplaceMelodic(e.target.checked)}
                className="h-4 w-4 rounded border-[#1F2B46] bg-[#070B14] accent-teal-400"
              />
              <span>Incluir acordes, bajo y melodía base</span>
            </label>

            <div className="flex items-center gap-1 rounded-lg border border-[#1F2B46] bg-[#0E1525] p-1">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'caribe', label: 'Latino' },
                  { id: 'global', label: 'Global' },
                  { id: 'mundo', label: 'Mundo' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRegionFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    regionFilter === tab.id
                      ? 'bg-[#1F2B46] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredGenres.map((genre) => {
            const isActive = project.genreId === genre.id;
            return (
              <button
                key={genre.id}
                type="button"
                onClick={() => onApplyGenre(genre.id, replaceMelodic)}
                className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                  isActive
                    ? 'border-teal-400/70 bg-teal-500/10'
                    : 'border-[#1F2B46] bg-[#0E1525] hover:border-violet-400/50 hover:bg-[#141D32]'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="truncate font-display text-sm font-semibold text-white">
                      {genre.name}
                    </h3>
                    <span className="shrink-0 font-mono text-[11px] text-teal-400 tabular-nums">
                      {genre.bpm} BPM
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {genre.region} · {genre.timeSignature} · {genre.keyRoot}{' '}
                    {SCALE_DEFINITIONS[genre.scale].name.split(' ')[0]}
                  </p>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
                    {genre.description}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] font-medium">
                  <span className={isActive ? 'text-teal-300' : 'text-violet-300 group-hover:text-violet-200'}>
                    {isActive ? 'Patrón activo' : 'Aplicar patrón'}
                  </span>
                  <RotateCcw className="h-3.5 w-3.5 text-slate-500 group-hover:text-slate-300" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
