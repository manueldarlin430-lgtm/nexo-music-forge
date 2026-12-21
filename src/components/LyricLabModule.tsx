import { useState } from 'react';
import {
  Plus,
  Trash2,
  Sparkles,
  AlertCircle,
  Loader2,
  Check,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import type {
  GeminiIdeaResponse,
  LyricSection,
  LyricSectionType,
  MusicProject,
} from '../types/music';
import {
  KEY_ROOT_SPANISH,
  SCALE_DEFINITIONS,
  generateBassTrackFromProgression,
  generateChordTrackFromProgression,
  makeNoteId,
} from '../data/theory';

interface LyricLabModuleProps {
  project: MusicProject;
  onUpdateProject: (updater: (prev: MusicProject) => MusicProject) => void;
}

const SECTION_LABELS: Record<LyricSectionType, string> = {
  intro: 'Intro',
  verso: 'Verso',
  precoro: 'Pre-coro',
  coro: 'Coro',
  puente: 'Puente',
  outro: 'Outro',
};

export function LyricLabModule({ project, onUpdateProject }: LyricLabModuleProps) {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiIdeas, setAiIdeas] = useState<GeminiIdeaResponse | null>(null);
  const [appliedMsg, setAppliedMsg] = useState<string | null>(null);

  const totalWords = project.lyrics.reduce((sum, sec) => {
    const words = sec.text.trim().split(/\s+/).filter(Boolean);
    return sum + words.length;
  }, 0);

  const flashMsg = (msg: string) => {
    setAppliedMsg(msg);
    window.setTimeout(() => setAppliedMsg(null), 2600);
  };

  const addSection = (type: LyricSectionType) => {
    const count = project.lyrics.filter((s) => s.type === type).length + 1;
    const label =
      type === 'coro' || type === 'intro' || type === 'outro' || type === 'puente'
        ? SECTION_LABELS[type]
        : `${SECTION_LABELS[type]} ${count}`;
    const newSec: LyricSection = {
      id: makeNoteId('lyr'),
      type,
      label,
      text: '',
    };
    onUpdateProject((prev) => ({
      ...prev,
      lyrics: [...prev.lyrics, newSec],
      updatedAt: new Date().toISOString(),
    }));
  };

  const updateSection = (id: string, patch: Partial<LyricSection>) => {
    onUpdateProject((prev) => ({
      ...prev,
      lyrics: prev.lyrics.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const removeSection = (id: string) => {
    onUpdateProject((prev) => ({
      ...prev,
      lyrics: prev.lyrics.filter((s) => s.id !== id),
      updatedAt: new Date().toISOString(),
    }));
  };

  const moveSection = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= project.lyrics.length) return;
    onUpdateProject((prev) => {
      const next = [...prev.lyrics];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, lyrics: next, updatedAt: new Date().toISOString() };
    });
  };

  const askGeminiIdeas = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/gemini/ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: project.title,
          genre: project.genreLabel,
          subgenre: project.subgenre,
          mood: project.mood,
          topic: project.topic,
          language: project.language,
          bpm: project.bpm,
          musicalKey: `${project.keyRoot} ${SCALE_DEFINITIONS[project.scale].name}`,
          timeSignature: project.timeSignature,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        ideas?: GeminiIdeaResponse;
        error?: string;
      };
      if (!res.ok || !data.ideas) {
        setAiError(
          data.error ||
            'Gemini no está disponible en este momento. Puedes seguir escribiendo y editando tu letra manualmente.'
        );
        return;
      }
      setAiIdeas(data.ideas);
    } catch {
      setAiError(
        'No se pudo conectar con el servicio de ideas. El estudio completo sigue funcionando de forma local sin Gemini.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const applyTitle = (title: string) => {
    onUpdateProject((prev) => ({ ...prev, title, updatedAt: new Date().toISOString() }));
    flashMsg(`Título actualizado a "${title}".`);
  };

  const applyChordProgression = (chords: string[]) => {
    onUpdateProject((prev) => ({
      ...prev,
      chordProgression: chords,
      notes: {
        ...prev.notes,
        chords: generateChordTrackFromProgression(chords, prev.bars, prev.timeSignature, 'block'),
        bass: generateBassTrackFromProgression(chords, prev.bars, prev.timeSignature, 'root'),
      },
      updatedAt: new Date().toISOString(),
    }));
    flashMsg('Progresión de acordes y bajo aplicada al proyecto.');
  };

  const applySuggestedLyrics = (items: GeminiIdeaResponse['letraOriginal']) => {
    const newSections: LyricSection[] = items.map((it) => {
      const normalized = it.tipo.toLowerCase();
      const type: LyricSectionType =
        normalized === 'intro' ||
        normalized === 'verso' ||
        normalized === 'precoro' ||
        normalized === 'coro' ||
        normalized === 'puente' ||
        normalized === 'outro'
          ? normalized
          : 'verso';
      return {
        id: makeNoteId('lyr'),
        type,
        label: it.etiqueta || SECTION_LABELS[type],
        text: it.texto,
      };
    });
    onUpdateProject((prev) => ({
      ...prev,
      lyrics: newSections,
      updatedAt: new Date().toISOString(),
    }));
    flashMsg('Letra original aplicada a tus secciones editables.');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#1F2B46] pb-5 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Lyric Lab
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Organiza verso, coro y puente. {totalWords} palabras en total · Idioma: {project.language} ·{' '}
            {KEY_ROOT_SPANISH[project.keyRoot].split(' ')[0]} {SCALE_DEFINITIONS[project.scale].name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {appliedMsg && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-300">
              <Check className="h-3.5 w-3.5" />
              {appliedMsg}
            </span>
          )}
          <button
            type="button"
            onClick={askGeminiIdeas}
            disabled={aiLoading}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-60 whitespace-nowrap"
          >
            {aiLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {aiLoading ? 'Generando ideas...' : 'Ideas con Gemini'}
          </button>
        </div>
      </div>

      {/* Honest Error / Fallback Notice */}
      {aiError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <p className="font-semibold">Aviso sobre Ideas con Gemini</p>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-200/90">{aiError}</p>
          </div>
        </div>
      )}

      {/* Gemini Suggestions Card */}
      {aiIdeas && (
        <section className="space-y-4 rounded-xl border border-violet-500/40 bg-[#11192E] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Ideas sugeridas por Gemini
              </h2>
              <p className="text-xs text-slate-400">
                Haz clic en cualquier elemento para aplicarlo a tu canción actual.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAiIdeas(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cerrar sugerencias
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-medium text-teal-300">Títulos originales</p>
              <div className="flex flex-wrap gap-2">
                {aiIdeas.titulos.map((t, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => applyTitle(t)}
                    className="rounded-lg border border-[#1F2B46] bg-[#0B1120] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-teal-400 hover:text-white"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-teal-300">
                Tempo, tonalidad y progresión
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <button
                  type="button"
                  onClick={() => {
                    const bpm = Math.max(45, Math.min(220, Math.round(aiIdeas.bpmSugerido || 120)));
                    onUpdateProject((prev) => ({ ...prev, bpm, updatedAt: new Date().toISOString() }));
                    flashMsg(`BPM ajustado a ${bpm}.`);
                  }}
                  className="rounded-lg border border-[#1F2B46] bg-[#0B1120] px-2.5 py-1.5 font-mono hover:border-teal-400"
                >
                  Usar {Math.round(aiIdeas.bpmSugerido)} BPM
                </button>
                <span className="font-mono text-slate-400">
                  Tonalidad: {aiIdeas.tonalidadSugerida}
                </span>
                <button
                  type="button"
                  onClick={() => applyChordProgression(aiIdeas.progresionAcordes)}
                  className="rounded-lg border border-violet-500/40 bg-violet-500/15 px-2.5 py-1.5 font-mono text-violet-200 hover:bg-violet-500/25"
                >
                  Aplicar acordes: {aiIdeas.progresionAcordes.join(' - ')}
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-teal-300">Instrumentos recomendados</p>
              <p className="mt-1 text-xs text-slate-300">
                {aiIdeas.instrumentosSugeridos.join(' · ')}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-teal-300">Estructura recomendada</p>
              <p className="mt-1 text-xs text-slate-300">
                {aiIdeas.estructuraSugerida.join(' → ')}
              </p>
            </div>
          </div>

          <div className="border-t border-[#1F2B46] pt-3">
            <p className="text-xs text-slate-300">
              <strong className="text-white">Consejo de producción:</strong>{' '}
              {aiIdeas.consejoProduccion}
            </p>
          </div>

          {aiIdeas.letraOriginal?.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1F2B46] pt-3">
              <p className="text-xs text-slate-400">
                Se generó un borrador original con {aiIdeas.letraOriginal.length} secciones de letra.
              </p>
              <button
                type="button"
                onClick={() => applySuggestedLyrics(aiIdeas.letraOriginal)}
                className="rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400"
              >
                Reemplazar letra con este borrador
              </button>
            </div>
          )}
        </section>
      )}

      {/* Add section buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs text-slate-400">Añadir sección:</span>
        {(['intro', 'verso', 'precoro', 'coro', 'puente', 'outro'] as LyricSectionType[]).map(
          (type) => (
            <button
              key={type}
              type="button"
              onClick={() => addSection(type)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1F2B46] bg-[#0E1525] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-teal-400/60 hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              {SECTION_LABELS[type]}
            </button>
          )
        )}
      </div>

      {/* Main Editor Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_290px]">
        <div className="space-y-4">
          {project.lyrics.map((section, idx) => {
            const lineCount = section.text.split('\n').filter((l) => l.trim()).length;
            return (
              <div
                key={section.id}
                className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={section.label}
                      onChange={(e) => updateSection(section.id, { label: e.target.value })}
                      className="w-36 rounded-md border border-[#1F2B46] bg-[#070B14] px-2.5 py-1 text-sm font-semibold text-white"
                      aria-label="Nombre de la sección"
                    />
                    <span className="text-xs text-slate-500 tabular-nums">
                      {lineCount} {lineCount === 1 ? 'línea' : 'líneas'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveSection(idx, -1)}
                      disabled={idx === 0}
                      className="rounded p-1.5 text-slate-400 hover:bg-[#141D32] hover:text-white disabled:opacity-30"
                      title="Subir sección"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSection(idx, 1)}
                      disabled={idx === project.lyrics.length - 1}
                      className="rounded p-1.5 text-slate-400 hover:bg-[#141D32] hover:text-white disabled:opacity-30"
                      title="Bajar sección"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSection(section.id)}
                      className="rounded p-1.5 text-slate-400 hover:bg-[#141D32] hover:text-rose-400"
                      title="Eliminar sección"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={4}
                  value={section.text}
                  onChange={(e) => updateSection(section.id, { text: e.target.value })}
                  placeholder={`Escribe aquí el ${section.label.toLowerCase()}...`}
                  className="w-full resize-y rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2.5 text-sm leading-relaxed text-slate-100 placeholder-slate-500 focus:border-teal-400"
                />
              </div>
            );
          })}
        </div>

        {/* Rhyming / Creative Notes Pad */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-4">
            <h2 className="text-sm font-semibold text-white">Bloc de rimas e ideas</h2>
            <p className="mt-1 text-xs text-slate-400">
              Anota palabras clave, frases sueltas o ganchos para tu canción.
            </p>
            <textarea
              rows={10}
              value={project.rhymingNotes}
              onChange={(e) =>
                onUpdateProject((prev) => ({
                  ...prev,
                  rhymingNotes: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              placeholder="Ej: cielo / vuelo / anhelo..."
              className="mt-3 w-full resize-y rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 py-2 text-xs leading-relaxed text-slate-200 placeholder-slate-500 focus:border-violet-400"
            />
          </div>

          <div className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-4 text-xs leading-relaxed text-slate-400">
            <p className="font-semibold text-slate-200">Nota transparente</p>
            <p className="mt-1">
              NEXO MUSIC FORGE te ayuda a escribir letras y componer la base instrumental sintetizada. No genera voces cantadas realistas ni clona voces humanas.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
