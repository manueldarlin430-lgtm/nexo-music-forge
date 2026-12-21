import {
  Play,
  Pause,
  Square,
  Repeat,
  Volume2,
  VolumeX,
  Timer,
} from 'lucide-react';
import type { MusicProject } from '../types/music';
import type { TransportSnapshot } from '../audio/engine';
import { getStepsPerBar } from '../data/theory';

interface TransportBarProps {
  project: MusicProject;
  transport: TransportSnapshot;
  loop: boolean;
  metronome: boolean;
  onPlayPause: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onToggleMetronome: () => void;
  onBpmChange: (bpm: number) => void;
  onMasterVolumeChange: (vol: number) => void;
  onSeekStep: (step: number) => void;
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function TransportBar({
  project,
  transport,
  loop,
  metronome,
  onPlayPause,
  onStop,
  onToggleLoop,
  onToggleMetronome,
  onBpmChange,
  onMasterVolumeChange,
  onSeekStep,
}: TransportBarProps) {
  const stepsPerBar = getStepsPerBar(project.timeSignature);
  const beatSize = project.timeSignature === '6/8' ? 2 : 4;
  const bar = Math.floor(transport.currentStep / stepsPerBar) + 1;
  const stepInBar = transport.currentStep % stepsPerBar;
  const beat = Math.floor(stepInBar / beatSize) + 1;
  const sub = (stepInBar % beatSize) + 1;

  const progressPct = Math.max(0, Math.min(100, transport.progress * 100));

  return (
    <footer
      className="z-30 shrink-0 border-t border-[#1F2B46] bg-[#0B1120] px-3 py-2 sm:px-5 sm:py-2.5"
      aria-label="Controles de reproducción"
    >
      {/* Synchronized seek progress bar */}
      <div className="mb-2 flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={Math.max(1, transport.totalSteps - 1)}
          value={Math.min(transport.currentStep, Math.max(0, transport.totalSteps - 1))}
          onChange={(e) => onSeekStep(Number(e.target.value))}
          aria-label="Posición de reproducción"
          className="studio-slider h-1.5 flex-1 accent-teal-400"
          style={{
            background: `linear-gradient(to right, #2DD4BF ${progressPct}%, #1F2B46 ${progressPct}%)`,
          }}
        />
        <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
          {formatClock(transport.elapsedSeconds)} / {formatClock(transport.totalSeconds)}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
        {/* Playback buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onPlayPause}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-violet-500 whitespace-nowrap shrink-0"
            aria-label={transport.isPlaying ? 'Pausar reproducción' : 'Reproducir proyecto'}
          >
            {transport.isPlaying ? (
              <>
                <Pause className="h-4 w-4 fill-current" />
                <span className="hidden sm:inline">Pausar</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                <span className="hidden sm:inline">Reproducir</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStop}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#1F2B46] bg-[#141D32] text-slate-200 transition-colors hover:border-slate-500 hover:text-white shrink-0"
            aria-label="Detener y volver al inicio"
            title="Detener"
          >
            <Square className="h-4 w-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onToggleLoop}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              loop
                ? 'border-teal-500/60 bg-teal-500/15 text-teal-300'
                : 'border-[#1F2B46] bg-[#141D32] text-slate-400 hover:text-slate-200'
            }`}
            aria-pressed={loop}
            title="Repetir en bucle"
          >
            <Repeat className="h-4 w-4" />
            <span className="hidden md:inline">Loop</span>
          </button>

          <button
            type="button"
            onClick={onToggleMetronome}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              metronome
                ? 'border-violet-400/60 bg-violet-500/20 text-violet-200'
                : 'border-[#1F2B46] bg-[#141D32] text-slate-400 hover:text-slate-200'
            }`}
            aria-pressed={metronome}
            title="Activar o desactivar metrónomo"
          >
            <Timer className="h-4 w-4" />
            <span className="hidden md:inline">Metrónomo</span>
          </button>
        </div>

        {/* Position & Tempo */}
        <div className="flex items-center gap-3 sm:gap-5">
          <div className="hidden items-baseline gap-2 sm:flex">
            <span className="text-[11px] text-slate-500">Compás</span>
            <span className="font-mono text-sm font-semibold text-teal-300 tabular-nums">
              {bar}.{beat}.{sub}
            </span>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span>BPM</span>
            <input
              type="number"
              min={45}
              max={220}
              value={project.bpm}
              onChange={(e) => {
                const v = Math.max(45, Math.min(220, Number(e.target.value) || 120));
                onBpmChange(v);
              }}
              className="w-16 rounded-md border border-[#1F2B46] bg-[#141D32] px-2 py-1.5 text-center font-mono text-xs font-semibold text-white tabular-nums"
              aria-label="Tempo en BPM"
            />
          </label>

          <span className="hidden font-mono text-xs text-slate-400 tabular-nums md:inline">
            {project.timeSignature}
          </span>
        </div>

        {/* Master Volume */}
        <div className="hidden items-center gap-2 md:flex">
          <button
            type="button"
            onClick={() => onMasterVolumeChange(project.effects.masterVolume > 0.01 ? 0 : 0.85)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-[#141D32] hover:text-white"
            aria-label="Silenciar volumen maestro"
          >
            {project.effects.masterVolume <= 0.01 ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={project.effects.masterVolume}
            onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
            aria-label="Volumen maestro"
            className="studio-slider w-24"
          />
          <span className="w-9 text-right font-mono text-xs text-slate-400 tabular-nums">
            {Math.round(project.effects.masterVolume * 100)}%
          </span>
        </div>
      </div>
    </footer>
  );
}
