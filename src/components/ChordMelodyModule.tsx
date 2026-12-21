import { useState } from 'react';
import { Volume2, Wand2, Plus, Trash2, Check } from 'lucide-react';
import type { MusicProject } from '../types/music';
import {
  PROGRESSION_PRESETS,
  SCALE_DEFINITIONS,
  generateBassTrackFromProgression,
  generateChordTrackFromProgression,
  generateSuggestedMelody,
  getDiatonicChords,
  getScalePitchClasses,
  KEY_ROOT_SPANISH,
  parseChordSymbol,
} from '../data/theory';
import { audioEngine } from '../audio/engine';

interface ChordMelodyModuleProps {
  project: MusicProject;
  onUpdateProject: (updater: (prev: MusicProject) => MusicProject) => void;
}

const NOTE_LABELS = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

export function ChordMelodyModule({ project, onUpdateProject }: ChordMelodyModuleProps) {
  const [chordStyle, setChordStyle] = useState<
    'block' | 'offbeat' | 'montuno' | 'arp' | 'stab' | 'bachata' | 'pad' | 'strum'
  >('block');
  const [bassStyle, setBassStyle] = useState<
    'root' | 'tumbao' | 'dembow' | 'walking' | 'eighth' | 'arpeggio' | 'syncopated' | 'logdrum' | 'pedal'
  >('root');
  const [melodyDensity, setMelodyDensity] = useState<'simple' | 'equilibrada' | 'activa'>('equilibrada');
  const [feedback, setFeedback] = useState<string | null>(null);

  const diatonic = getDiatonicChords(project.keyRoot, project.scale);
  const scalePcs = getScalePitchClasses(project.keyRoot, project.scale);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const applyChordsAndBass = (progression: string[], includeBass = true) => {
    onUpdateProject((prev) => ({
      ...prev,
      chordProgression: progression,
      notes: {
        ...prev.notes,
        chords: generateChordTrackFromProgression(
          progression,
          prev.bars,
          prev.timeSignature,
          chordStyle
        ),
        bass: includeBass
          ? generateBassTrackFromProgression(
              progression,
              prev.bars,
              prev.timeSignature,
              bassStyle
            )
          : prev.notes.bass,
      },
      updatedAt: new Date().toISOString(),
    }));
    showToast(
      includeBass
        ? 'Acordes y línea de bajo aplicados al proyecto.'
        : 'Acordes aplicados al proyecto.'
    );
  };

  const applySuggestedMelody = () => {
    const newMelody = generateSuggestedMelody(
      project.keyRoot,
      project.scale,
      project.bars,
      project.timeSignature,
      melodyDensity
    );
    onUpdateProject((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        melody: newMelody,
      },
      updatedAt: new Date().toISOString(),
    }));
    showToast('Nueva melodía sugerida añadida a la pista Melodía.');
  };

  const updateSlot = (idx: number, value: string) => {
    onUpdateProject((prev) => {
      const next = [...prev.chordProgression];
      next[idx] = value;
      return { ...prev, chordProgression: next, updatedAt: new Date().toISOString() };
    });
  };

  const addSlot = () => {
    onUpdateProject((prev) => ({
      ...prev,
      chordProgression: [...prev.chordProgression, diatonic[0]?.symbol || project.keyRoot],
      updatedAt: new Date().toISOString(),
    }));
  };

  const removeSlot = (idx: number) => {
    if (project.chordProgression.length <= 1) return;
    onUpdateProject((prev) => ({
      ...prev,
      chordProgression: prev.chordProgression.filter((_, i) => i !== idx),
      updatedAt: new Date().toISOString(),
    }));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-8">
      <div className="flex flex-col justify-between gap-3 border-b border-[#1F2B46] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Chord & Melody Lab
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Escala activa: <span className="font-medium text-teal-300">{KEY_ROOT_SPANISH[project.keyRoot]} {SCALE_DEFINITIONS[project.scale].name}</span> — {SCALE_DEFINITIONS[project.scale].description}
          </p>
        </div>

        {feedback && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/15 px-3 py-2 text-xs font-medium text-teal-200">
            <Check className="h-3.5 w-3.5" />
            {feedback}
          </div>
        )}
      </div>

      {/* Active Scale Notes & Diatonic Chords */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5">
          <h2 className="text-base font-semibold text-white">Notas de la escala</h2>
          <p className="mt-1 text-xs text-slate-400">
            Pulsa cada nota para escuchar cómo suena dentro de la tonalidad actual.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {scalePcs.map((pc, idx) => (
              <button
                key={`${pc}_${idx}`}
                type="button"
                onClick={() => audioEngine.previewNote('melody', 60 + pc, 0.5)}
                className="flex min-w-[54px] flex-col items-center rounded-lg border border-[#1F2B46] bg-[#141D32] px-3 py-2.5 text-center transition-colors hover:border-teal-400/70 hover:bg-teal-500/10"
              >
                <span className="text-sm font-bold text-white">{NOTE_LABELS[pc]}</span>
                <span className="mt-0.5 font-mono text-[10px] text-slate-400">G{idx + 1}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5">
          <h2 className="text-base font-semibold text-white">Acordes diatónicos</h2>
          <p className="mt-1 text-xs text-slate-400">
            Haz clic para escuchar el acorde. Úsalos para armar tu progresión.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {diatonic.map((ch) => (
              <button
                key={ch.roman + ch.symbol}
                type="button"
                onClick={() => audioEngine.previewChord(ch.midis)}
                className="flex min-w-[66px] flex-col items-center rounded-lg border border-[#1F2B46] bg-[#141D32] px-3 py-2.5 transition-colors hover:border-violet-400/70 hover:bg-violet-500/15"
              >
                <span className="font-mono text-sm font-bold text-white">{ch.symbol}</span>
                <span className="mt-0.5 text-[11px] text-violet-300">{ch.roman}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Editable Chord Progression Builder */}
      <section className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Tu progresión de acordes</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Edita los acordes (ej. Am, F, C, G, Dm7, E7) y aplícalos a las pistas Acordes y Bajo.
            </p>
          </div>

          <button
            type="button"
            onClick={addSlot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2B46] bg-[#141D32] px-3 py-2 text-xs font-medium text-slate-200 hover:border-teal-400/60"
          >
            <Plus className="h-3.5 w-3.5" />
            Añadir acorde
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {project.chordProgression.map((symbol, idx) => (
            <div
              key={idx}
              className="flex items-center gap-1.5 rounded-lg border border-[#1F2B46] bg-[#070B14] p-2"
            >
              <span className="w-6 shrink-0 text-center font-mono text-[11px] text-slate-500">
                C{idx + 1}
              </span>
              <input
                type="text"
                value={symbol}
                onChange={(e) => updateSlot(idx, e.target.value)}
                aria-label={`Acorde ${idx + 1}`}
                className="min-w-0 flex-1 bg-transparent font-mono text-sm font-semibold text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => audioEngine.previewChord(parseChordSymbol(symbol, 3).midis)}
                className="rounded p-1.5 text-slate-400 hover:bg-[#141D32] hover:text-teal-300"
                title="Escuchar acorde"
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
              {project.chordProgression.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeSlot(idx)}
                  className="rounded p-1.5 text-slate-500 hover:bg-[#141D32] hover:text-rose-400"
                  title="Quitar acorde"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-[#1F2B46] pt-4">
          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Estilo de acordes</span>
            <select
              value={chordStyle}
              onChange={(e) => setChordStyle(e.target.value as typeof chordStyle)}
              className="h-10 rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 text-sm text-white"
            >
              <option value="block">Bloques suaves</option>
              <option value="pad">Pad sostenido</option>
              <option value="arp">Arpegio</option>
              <option value="montuno">Montuno latino</option>
              <option value="bachata">Arpegio bachata</option>
              <option value="offbeat">Contratiempo (reggae/cumbia)</option>
              <option value="stab">Golpes rítmicos</option>
              <option value="strum">Rasgueo guitarra</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Estilo de bajo</span>
            <select
              value={bassStyle}
              onChange={(e) => setBassStyle(e.target.value as typeof bassStyle)}
              className="h-10 rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 text-sm text-white"
            >
              <option value="root">Raíz y quinta</option>
              <option value="tumbao">Tumbao caribeño</option>
              <option value="dembow">Dembow / Reguetón</option>
              <option value="syncopated">Sincopado</option>
              <option value="walking">Walking bass (jazz)</option>
              <option value="eighth">Corcheas (pop/rock)</option>
              <option value="logdrum">Log-drum (amapiano)</option>
              <option value="arpeggio">Arpegiado</option>
              <option value="pedal">Nota pedal</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => applyChordsAndBass(project.chordProgression, true)}
            className="h-10 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-violet-500 whitespace-nowrap"
          >
            Aplicar acordes y bajo
          </button>

          <button
            type="button"
            onClick={() => applyChordsAndBass(project.chordProgression, false)}
            className="h-10 rounded-lg border border-[#1F2B46] bg-[#141D32] px-4 text-sm font-medium text-slate-200 hover:border-violet-400/60 whitespace-nowrap"
          >
            Solo acordes
          </button>
        </div>
      </section>

      {/* Preset Progressions */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-white">Progresiones sugeridas</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PROGRESSION_PRESETS.map((preset) => {
            const chords = preset.getChords(project.keyRoot, project.scale);
            return (
              <div
                key={preset.id}
                className="flex flex-col justify-between rounded-xl border border-[#1F2B46] bg-[#0E1525] p-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-white">{preset.name}</h3>
                  <p className="mt-0.5 text-xs text-slate-400">{preset.mood}</p>
                  <p className="mt-3 font-mono text-sm font-semibold text-teal-300">
                    {chords.join('  ·  ')}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500">
                    {preset.chordsByRoman.join(' - ')}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyChordsAndBass(chords, true)}
                    className="flex-1 rounded-lg bg-[#141D32] px-3 py-2 text-xs font-medium text-white hover:bg-violet-600/80"
                  >
                    Aplicar al proyecto
                  </button>
                  <button
                    type="button"
                    onClick={() => audioEngine.previewChord(parseChordSymbol(chords[0], 3).midis)}
                    className="rounded-lg border border-[#1F2B46] bg-[#070B14] p-2 text-slate-300 hover:border-teal-400/60 hover:text-teal-300"
                    title="Probar primer acorde"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Melody Generator */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-white">Generador de melodías editables</h2>
          <p className="mt-1 text-xs text-slate-400">
            Crea un motivo original respetando tu escala ({SCALE_DEFINITIONS[project.scale].name}) y compás ({project.timeSignature}). Luego podrás editar cada nota en Composer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={melodyDensity}
            onChange={(e) => setMelodyDensity(e.target.value as typeof melodyDensity)}
            aria-label="Densidad melódica"
            className="h-10 rounded-lg border border-[#1F2B46] bg-[#070B14] px-3 text-sm text-white"
          >
            <option value="simple">Melodía simple</option>
            <option value="equilibrada">Equilibrada</option>
            <option value="activa">Rítmica / activa</option>
          </select>

          <button
            type="button"
            onClick={applySuggestedMelody}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-teal-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 whitespace-nowrap"
          >
            <Wand2 className="h-4 w-4" />
            Sugerir melodía
          </button>
        </div>
      </section>
    </div>
  );
}
