import { Shuffle, Trash2, Volume2, VolumeX, Play } from 'lucide-react';
import type { DrumVoiceId, MusicProject } from '../types/music';
import { WORLD_GENRES } from '../data/genres';
import { getStepsPerBar } from '../data/theory';
import { audioEngine } from '../audio/engine';

interface RhythmModuleProps {
  project: MusicProject;
  currentStep: number;
  isPlaying: boolean;
  onUpdateProject: (updater: (prev: MusicProject) => MusicProject) => void;
  onApplyGenre: (genreId: string, replaceMelodic: boolean) => void;
}

export function RhythmModule({
  project,
  currentStep,
  isPlaying,
  onUpdateProject,
  onApplyGenre,
}: RhythmModuleProps) {
  const stepsPerBar = getStepsPerBar(project.timeSignature);
  const activeStepInBar = isPlaying ? currentStep % stepsPerBar : -1;
  const beatGroup = project.timeSignature === '6/8' ? 2 : 4;

  const toggleStep = (voiceId: DrumVoiceId, stepIdx: number, shiftAccent = false) => {
    onUpdateProject((prev) => {
      const drums = prev.drums.map((row) => {
        if (row.id !== voiceId) return row;
        const nextSteps = row.steps.map((st, idx) => {
          if (idx !== stepIdx) return st;
          if (shiftAccent) {
            return { active: true, accent: !st.accent };
          }
          if (!st.active) return { active: true, accent: false };
          return { active: false, accent: false };
        });
        return { ...row, steps: nextSteps };
      });
      return { ...prev, drums, updatedAt: new Date().toISOString() };
    });
    const track = project.drums.find((d) => d.id === voiceId);
    if (track && !track.steps[stepIdx]?.active) {
      audioEngine.previewDrum(voiceId, shiftAccent);
    }
  };

  const toggleRowMute = (voiceId: DrumVoiceId) => {
    onUpdateProject((prev) => ({
      ...prev,
      drums: prev.drums.map((r) => (r.id === voiceId ? { ...r, muted: !r.muted } : r)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const updateRowVolume = (voiceId: DrumVoiceId, volume: number) => {
    onUpdateProject((prev) => ({
      ...prev,
      drums: prev.drums.map((r) => (r.id === voiceId ? { ...r, volume } : r)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const updateRowPitch = (voiceId: DrumVoiceId, pitch: number) => {
    onUpdateProject((prev) => ({
      ...prev,
      drums: prev.drums.map((r) => (r.id === voiceId ? { ...r, pitch } : r)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const clearAll = () => {
    onUpdateProject((prev) => ({
      ...prev,
      drums: prev.drums.map((r) => ({
        ...r,
        steps: r.steps.map(() => ({ active: false, accent: false })),
      })),
      updatedAt: new Date().toISOString(),
    }));
  };

  const randomizePattern = () => {
    onUpdateProject((prev) => ({
      ...prev,
      drums: prev.drums.map((r) => {
        const prob =
          r.id === 'kick' ? 0.28 : r.id === 'snare' ? 0.2 : r.id === 'hihat' ? 0.55 : 0.18;
        return {
          ...r,
          steps: r.steps.map((_, idx) => {
            const forceKick = r.id === 'kick' && idx === 0;
            const active = forceKick || Math.random() < prob;
            return {
              active,
              accent: active && (idx % beatGroup === 0 || Math.random() < 0.25),
            };
          }),
        };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  const fillRow = (voiceId: DrumVoiceId, every: number) => {
    onUpdateProject((prev) => ({
      ...prev,
      drums: prev.drums.map((r) => {
        if (r.id !== voiceId) return r;
        return {
          ...r,
          steps: r.steps.map((_, idx) => ({
            active: idx % every === 0,
            accent: idx % (every * 2) === 0,
          })),
        };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#1F2B46] pb-5 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Rhythm Engine
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Secuenciador por pasos editable ({stepsPerBar} pasos en {project.timeSignature}). Haz clic para activar o desactivar, y Shift + clic para acentuar el golpe.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={project.genreId === 'custom' ? '' : project.genreId}
            onChange={(e) => {
              if (e.target.value) onApplyGenre(e.target.value, false);
            }}
            aria-label="Cambiar patrón por género"
            className="h-10 rounded-lg border border-[#1F2B46] bg-[#141D32] px-3 text-sm text-white focus:border-teal-400"
          >
            <option value="" disabled>
              Cargar ritmo de género...
            </option>
            {WORLD_GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.bpm} BPM · {g.timeSignature})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={randomizePattern}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#1F2B46] bg-[#141D32] px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-violet-400/60 hover:text-white whitespace-nowrap"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Variación
          </button>

          <button
            type="button"
            onClick={clearAll}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#1F2B46] bg-[#141D32] px-3.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-400/60 hover:text-rose-200 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Limpiar
          </button>
        </div>
      </div>

      {/* Step Sequencer Matrix */}
      <div className="overflow-x-auto rounded-xl border border-[#1F2B46] bg-[#0E1525] p-4 sm:p-5">
        <div className="min-w-[780px] space-y-2.5">
          {/* Step header */}
          <div className="grid grid-cols-[220px_1fr] items-center gap-3 pb-1">
            <div className="text-[11px] font-medium text-slate-500">
              Instrumento · Vol · Tono
            </div>
            <div
              className="grid gap-1.5"
              style={{ gridTemplateColumns: `repeat(${stepsPerBar}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: stepsPerBar }, (_, i) => {
                const isBeatStart = i % beatGroup === 0;
                const isCurrent = activeStepInBar === i;
                return (
                  <div
                    key={i}
                    className={`text-center font-mono text-[11px] tabular-nums ${
                      isCurrent
                        ? 'font-bold text-teal-300'
                        : isBeatStart
                          ? 'font-semibold text-slate-300'
                          : 'text-slate-600'
                    }`}
                  >
                    {i + 1}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Drum rows */}
          {project.drums.map((row) => (
            <div
              key={row.id}
              className={`grid grid-cols-[220px_1fr] items-center gap-3 rounded-lg px-2 py-2 transition-colors ${
                row.muted ? 'opacity-50' : 'bg-[#0B1120]/70'
              }`}
            >
              {/* Row Controls */}
              <div className="flex flex-col gap-1.5 pr-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => audioEngine.previewDrum(row.id, false)}
                    className="flex min-w-0 items-center gap-2 text-left text-sm font-medium text-white hover:text-teal-300"
                    title="Escuchar sonido"
                  >
                    <Play className="h-3 w-3 shrink-0 fill-current text-teal-400" />
                    <span className="truncate">{row.name}</span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => fillRow(row.id, 2)}
                      className="rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-400 hover:bg-[#141D32] hover:text-white"
                      title="Llenar cada 2 pasos"
                    >
                      1/2
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleRowMute(row.id)}
                      className="rounded p-1 text-slate-400 hover:bg-[#141D32] hover:text-white"
                      aria-label={row.muted ? `Activar ${row.name}` : `Silenciar ${row.name}`}
                    >
                      {row.muted ? (
                        <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={row.volume}
                    onChange={(e) => updateRowVolume(row.id, Number(e.target.value))}
                    aria-label={`Volumen de ${row.name}`}
                    className="studio-slider flex-1"
                  />
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.05}
                    value={row.pitch}
                    onChange={(e) => updateRowPitch(row.id, Number(e.target.value))}
                    aria-label={`Tono de ${row.name}`}
                    title={`Tono: ${row.pitch.toFixed(2)}x`}
                    className="studio-slider studio-slider-violet w-14"
                  />
                </div>
              </div>

              {/* Step pads */}
              <div
                className="grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${stepsPerBar}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: stepsPerBar }, (_, stepIdx) => {
                  const st = row.steps[stepIdx] ?? { active: false, accent: false };
                  const isBeatStart = stepIdx % beatGroup === 0;
                  const isCurrent = activeStepInBar === stepIdx;
                  return (
                    <button
                      key={stepIdx}
                      type="button"
                      onClick={(e) => toggleStep(row.id, stepIdx, e.shiftKey)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        toggleStep(row.id, stepIdx, true);
                      }}
                      aria-label={`${row.name} paso ${stepIdx + 1}${st.active ? (st.accent ? ' acentuado' : ' activo') : ' inactivo'}`}
                      aria-pressed={st.active}
                      className={`relative flex h-11 items-center justify-center rounded-md border transition-all ${
                        st.active
                          ? st.accent
                            ? 'border-teal-300 bg-teal-400 text-slate-950 shadow-sm shadow-teal-500/20'
                            : 'border-violet-400/80 bg-violet-600/85 text-white'
                          : isBeatStart
                            ? 'border-[#2A3B60] bg-[#141D32] hover:border-slate-400'
                            : 'border-[#1B263D] bg-[#0F172A] hover:border-slate-500'
                      } ${isCurrent ? 'ring-2 ring-teal-300 ring-offset-1 ring-offset-[#0E1525]' : ''}`}
                    >
                      {st.active && st.accent && (
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick genre rhythm switcher */}
      <div className="space-y-3">
        <p className="text-xs font-medium text-slate-400">
          Cambio rápido de patrón (ajusta BPM y compás sin borrar tu melodía)
        </p>
        <div className="flex flex-wrap gap-2">
          {WORLD_GENRES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onApplyGenre(g.id, false)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                project.genreId === g.id
                  ? 'border-teal-400/70 bg-teal-500/15 text-teal-200'
                  : 'border-[#1F2B46] bg-[#0E1525] text-slate-300 hover:border-violet-400/50 hover:text-white'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
