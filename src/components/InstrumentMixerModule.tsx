import { Volume2 } from 'lucide-react';
import type {
  InstrumentTimbre,
  MasterEffects,
  MusicProject,
  TrackId,
  TrackMixer,
} from '../types/music';
import { TIMBRE_OPTIONS } from '../audio/synthVoices';
import { audioEngine } from '../audio/engine';
import { trackColor } from '../data/theory';

interface InstrumentMixerModuleProps {
  project: MusicProject;
  onUpdateProject: (updater: (prev: MusicProject) => MusicProject) => void;
}

const TRACK_ORDER: TrackId[] = ['melody', 'chords', 'bass', 'drums'];

export function InstrumentMixerModule({
  project,
  onUpdateProject,
}: InstrumentMixerModuleProps) {
  const updateTrack = (trackId: TrackId, patch: Partial<TrackMixer>) => {
    onUpdateProject((prev) => ({
      ...prev,
      mixer: {
        ...prev.mixer,
        [trackId]: {
          ...prev.mixer[trackId],
          ...patch,
        },
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const updateFx = (patch: Partial<MasterEffects>) => {
    onUpdateProject((prev) => ({
      ...prev,
      effects: {
        ...prev.effects,
        ...patch,
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const resetEffects = () => {
    updateFx({
      reverbMix: 0.22,
      reverbDecay: 1.8,
      delayMix: 0.14,
      delayTimeBeats: 0.5,
      delayFeedback: 0.32,
      filterType: 'lowpass',
      filterFrequency: 14500,
      filterQ: 0.9,
      eqLow: 1.5,
      eqMid: 0,
      eqHigh: 1,
    });
  };

  const previewTrack = (trackId: TrackId) => {
    if (trackId === 'drums') {
      audioEngine.previewDrum('kick', true);
      window.setTimeout(() => audioEngine.previewDrum('snare', false), 220);
      return;
    }
    const midi = trackId === 'bass' ? 40 : trackId === 'chords' ? 60 : 67;
    audioEngine.previewNote(trackId, midi, 0.55);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-8">
      <div className="border-b border-[#1F2B46] pb-5">
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
          Instrument Lab y Multitrack
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Ajusta sonidos sintetizados (Web Audio API), volumen, paneo, silencio/solo, tono y duración por pista, más efectos maestros.
        </p>
      </div>

      {/* Multitrack Mixer Strips */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {TRACK_ORDER.map((trackId) => {
          const track = project.mixer[trackId];
          const color = trackColor(trackId);
          return (
            <div
              key={trackId}
              className="flex flex-col justify-between rounded-xl border border-[#1F2B46] bg-[#0E1525] p-4"
            >
              <div className="space-y-4">
                {/* Track Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <h2 className="font-display text-base font-semibold text-white">
                      {track.name}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => previewTrack(trackId)}
                    className="rounded-md border border-[#1F2B46] bg-[#141D32] p-1.5 text-slate-300 hover:border-teal-400 hover:text-teal-300"
                    title="Probar sonido"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Mute / Solo */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateTrack(trackId, { muted: !track.muted })}
                    className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                      track.muted
                        ? 'border-rose-400/70 bg-rose-500/20 text-rose-200'
                        : 'border-[#1F2B46] bg-[#141D32] text-slate-300 hover:text-white'
                    }`}
                  >
                    {track.muted ? 'Silenciada' : 'Mute'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTrack(trackId, { solo: !track.solo })}
                    className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                      track.solo
                        ? 'border-teal-400/70 bg-teal-500/20 text-teal-200'
                        : 'border-[#1F2B46] bg-[#141D32] text-slate-300 hover:text-white'
                    }`}
                  >
                    {track.solo ? 'En Solo' : 'Solo'}
                  </button>
                </div>

                {/* Timbre selector for melodic tracks */}
                {trackId !== 'drums' && (
                  <label className="block">
                    <span className="mb-1 block text-xs text-slate-400">Instrumento / Timbre</span>
                    <select
                      value={track.timbre}
                      onChange={(e) =>
                        updateTrack(trackId, { timbre: e.target.value as InstrumentTimbre })
                      }
                      className="w-full rounded-lg border border-[#1F2B46] bg-[#070B14] px-2.5 py-2 text-xs text-white"
                    >
                      {TIMBRE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* Volume */}
                <label className="block">
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-slate-400">Volumen</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {Math.round(track.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={track.volume}
                    onChange={(e) => updateTrack(trackId, { volume: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </label>

                {/* Pan */}
                <label className="block">
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-slate-400">Paneo (I / D)</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {track.pan === 0
                        ? 'C'
                        : track.pan < 0
                          ? `I ${Math.abs(Math.round(track.pan * 100))}`
                          : `D ${Math.round(track.pan * 100)}`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.02}
                    value={track.pan}
                    onChange={(e) => updateTrack(trackId, { pan: Number(e.target.value) })}
                    className="studio-slider studio-slider-violet w-full"
                  />
                </label>

                {/* Synth shaping controls */}
                {trackId !== 'drums' && (
                  <div className="space-y-3 border-t border-[#1F2B46] pt-3">
                    <label className="block">
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-slate-400">Tono (octava)</span>
                        <span className="font-mono text-slate-200 tabular-nums">
                          {track.octaveShift > 0 ? `+${track.octaveShift}` : track.octaveShift}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-2}
                        max={2}
                        step={1}
                        value={track.octaveShift}
                        onChange={(e) =>
                          updateTrack(trackId, { octaveShift: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </label>

                    <label className="block">
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-slate-400">Duración nota</span>
                        <span className="font-mono text-slate-200 tabular-nums">
                          {track.durationScale.toFixed(1)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.3}
                        max={1.8}
                        step={0.1}
                        value={track.durationScale}
                        onChange={(e) =>
                          updateTrack(trackId, { durationScale: Number(e.target.value) })
                        }
                        className="studio-slider w-full"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="mb-1 block text-[11px] text-slate-400">Ataque</span>
                        <input
                          type="range"
                          min={0.005}
                          max={0.35}
                          step={0.005}
                          value={track.attack}
                          onChange={(e) =>
                            updateTrack(trackId, { attack: Number(e.target.value) })
                          }
                          className="studio-slider studio-slider-violet w-full"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11px] text-slate-400">Release</span>
                        <input
                          type="range"
                          min={0.05}
                          max={1.2}
                          step={0.05}
                          value={track.release}
                          onChange={(e) =>
                            updateTrack(trackId, { release: Number(e.target.value) })
                          }
                          className="studio-slider studio-slider-violet w-full"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Master FX Rack */}
      <section className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">Efectos maestros y ecualización</h2>
            <p className="text-xs text-slate-400">
              Se aplican en tiempo real durante la reproducción y también al exportar a WAV.
            </p>
          </div>
          <button
            type="button"
            onClick={resetEffects}
            className="rounded-lg border border-[#1F2B46] bg-[#141D32] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
          >
            Restablecer FX
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {/* Reverb */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-teal-300">Reverb</h3>
            <label className="block">
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-slate-400">Mezcla</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {Math.round(project.effects.reverbMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.85}
                step={0.01}
                value={project.effects.reverbMix}
                onChange={(e) => updateFx({ reverbMix: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </label>
            <label className="block">
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-slate-400">Cola (s)</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {project.effects.reverbDecay.toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={3.8}
                step={0.1}
                value={project.effects.reverbDecay}
                onChange={(e) => updateFx({ reverbDecay: Number(e.target.value) })}
                className="studio-slider studio-slider-violet w-full"
              />
            </label>
          </div>

          {/* Delay / Echo */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-teal-300">Eco / Delay</h3>
            <label className="block">
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-slate-400">Mezcla</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {Math.round(project.effects.delayMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.75}
                step={0.01}
                value={project.effects.delayMix}
                onChange={(e) => updateFx({ delayMix: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </label>
            <label className="block">
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-slate-400">Realimentación</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {Math.round(project.effects.delayFeedback * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.72}
                step={0.01}
                value={project.effects.delayFeedback}
                onChange={(e) => updateFx({ delayFeedback: Number(e.target.value) })}
                className="studio-slider studio-slider-violet w-full"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Tiempo (pulsos)</span>
              <select
                value={project.effects.delayTimeBeats}
                onChange={(e) => updateFx({ delayTimeBeats: Number(e.target.value) })}
                className="w-full rounded-md border border-[#1F2B46] bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
              >
                <option value={0.25}>1/16 (0.25)</option>
                <option value={0.375}>Tresillo (0.375)</option>
                <option value={0.5}>1/8 (0.5)</option>
                <option value={0.75}>Puntillo (0.75)</option>
                <option value={1}>1/4 (1.0)</option>
              </select>
            </label>
          </div>

          {/* Filter */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-teal-300">Filtro</h3>
            <label className="block">
              <span className="mb-1 block text-xs text-slate-400">Tipo</span>
              <select
                value={project.effects.filterType}
                onChange={(e) =>
                  updateFx({
                    filterType: e.target.value as MasterEffects['filterType'],
                  })
                }
                className="w-full rounded-md border border-[#1F2B46] bg-[#070B14] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="lowpass">Paso bajos (cálido)</option>
                <option value="highpass">Paso altos (ligero)</option>
                <option value="bandpass">Paso banda (radio)</option>
              </select>
            </label>
            <label className="block">
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-slate-400">Frecuencia</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {project.effects.filterFrequency >= 1000
                    ? `${(project.effects.filterFrequency / 1000).toFixed(1)} kHz`
                    : `${Math.round(project.effects.filterFrequency)} Hz`}
                </span>
              </div>
              <input
                type="range"
                min={250}
                max={18000}
                step={50}
                value={project.effects.filterFrequency}
                onChange={(e) => updateFx({ filterFrequency: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </label>
          </div>

          {/* Simple 3-band EQ */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-teal-300">Ecualización (3 bandas)</h3>
            {(
              [
                { key: 'eqLow', label: 'Graves (120 Hz)' },
                { key: 'eqMid', label: 'Medios (1.2 kHz)' },
                { key: 'eqHigh', label: 'Agudos (6 kHz)' },
              ] as const
            ).map((band) => (
              <label key={band.key} className="block">
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-400">{band.label}</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {project.effects[band.key] > 0 ? `+${project.effects[band.key]}` : project.effects[band.key]} dB
                  </span>
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={project.effects[band.key]}
                  onChange={(e) => updateFx({ [band.key]: Number(e.target.value) })}
                  className="studio-slider studio-slider-violet w-full"
                />
              </label>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
