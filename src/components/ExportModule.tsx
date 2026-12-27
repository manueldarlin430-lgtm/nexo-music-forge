import { useEffect, useState } from 'react';
import {
  FileAudio,
  FileMusic,
  FileText,
  FileJson,
  Loader2,
  Download,
  Check,
  AlertCircle,
} from 'lucide-react';
import type { MusicProject, TrackId } from '../types/music';
import { renderProjectToWav } from '../audio/offlineExport';
import { exportProjectToMidiBlob } from '../export/midiExport';
import {
  exportLyricsToTxtBlob,
  exportProjectToJsonBlob,
  safeFileName,
  triggerDownload,
} from '../export/textExport';
import ProtectionPanel from './ProtectionPanel';
import ChoirPanel from './ChoirPanel';

interface ExportModuleProps {
  project: MusicProject;
}

export function ExportModule({ project }: ExportModuleProps) {
  const [loops, setLoops] = useState(2);
  const [includeTracks, setIncludeTracks] = useState<Record<TrackId, boolean>>({
    melody: true,
    chords: true,
    bass: true,
    drums: true,
  });

  const [renderingWav, setRenderingWav] = useState(false);
  const [wavError, setWavError] = useState<string | null>(null);
  const [wavPreviewUrl, setWavPreviewUrl] = useState<string | null>(null);
  const [wavInfo, setWavInfo] = useState<{ sizeMb: string; durationSec: number } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (wavPreviewUrl) URL.revokeObjectURL(wavPreviewUrl);
    };
  }, [wavPreviewUrl]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2800);
  };

  const toggleTrack = (id: TrackId) => {
    setIncludeTracks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRenderAndDownloadWav = async (downloadImmediately: boolean) => {
    setRenderingWav(true);
    setWavError(null);
    try {
      const { blob, durationSeconds } = await renderProjectToWav(
        project,
        loops,
        includeTracks
      );
      if (wavPreviewUrl) URL.revokeObjectURL(wavPreviewUrl);
      const url = URL.createObjectURL(blob);
      setWavPreviewUrl(url);
      setWavInfo({
        sizeMb: (blob.size / (1024 * 1024)).toFixed(2),
        durationSec: durationSeconds,
      });

      if (downloadImmediately) {
        triggerDownload(blob, safeFileName(project.title, 'wav'));
        showToast('Audio WAV renderizado y descargado.');
      } else {
        showToast('Vista previa WAV lista para escuchar.');
      }
    } catch (err) {
      setWavError(
        err instanceof Error
          ? err.message
          : 'No se pudo renderizar el archivo WAV en este navegador.'
      );
    } finally {
      setRenderingWav(false);
    }
  };

  const handleDownloadMidi = () => {
    const blob = exportProjectToMidiBlob(project, includeTracks);
    triggerDownload(blob, safeFileName(project.title, 'mid'));
    showToast('Archivo MIDI descargado con todas las pistas seleccionadas.');
  };

  const handleDownloadTxt = () => {
    const blob = exportLyricsToTxtBlob(project);
    triggerDownload(blob, safeFileName(`${project.title}-letra`, 'txt'));
    showToast('Letra y ficha de canción descargadas en TXT.');
  };

  const handleDownloadJson = () => {
    const blob = exportProjectToJsonBlob(project);
    triggerDownload(blob, safeFileName(project.title, 'json'));
    showToast('Respaldo editable del proyecto descargado en JSON.');
  };

  const trackList: Array<{ id: TrackId; label: string }> = [
    { id: 'melody', label: 'Melodía' },
    { id: 'chords', label: 'Acordes' },
    { id: 'bass', label: 'Bajo' },
    { id: 'drums', label: 'Percusión' },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <div className="flex flex-col justify-between gap-3 border-b border-[#1F2B46] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Exportar
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Todo el renderizado se ejecuta 100% en tu navegador, gratis y sin subir tu música a servidores externos.
          </p>
        </div>

        {feedback && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-300">
            <Check className="h-4 w-4" />
            {feedback}
          </span>
        )}
      </div>

      {/* Track Selection */}
      <section className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5">
        <h2 className="text-sm font-semibold text-white">Pistas incluidas en WAV y MIDI</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          {trackList.map((tr) => (
            <label
              key={tr.id}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#1F2B46] bg-[#070B14] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-teal-400/50"
            >
              <input
                type="checkbox"
                checked={includeTracks[tr.id]}
                onChange={() => toggleTrack(tr.id)}
                className="h-4 w-4 accent-teal-400"
              />
              <span>{tr.label}</span>
            </label>
          ))}
        </div>
      </section>

      {/* WAV Offline Render Card */}
      <section className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3">
            <FileAudio className="mt-0.5 h-6 w-6 shrink-0 text-teal-400" />
            <div>
              <h2 className="text-base font-semibold text-white">Audio WAV estéreo (16-bit, 44.1 kHz)</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Renderizado offline real con todos tus sonidos sintetizados, paneo, volumen, reverb, eco, filtro y ecualización.
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 shrink-0">
            <span>Repeticiones:</span>
            <select
              value={loops}
              onChange={(e) => setLoops(Number(e.target.value))}
              className="rounded-lg border border-[#1F2B46] bg-[#070B14] px-2.5 py-1.5 font-mono text-xs text-white"
            >
              <option value={1}>1 vuelta</option>
              <option value={2}>2 vueltas</option>
              <option value={4}>4 vueltas</option>
              <option value={8}>8 vueltas</option>
            </select>
          </label>
        </div>

        {wavError && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{wavError}</span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={renderingWav}
            onClick={() => handleRenderAndDownloadWav(true)}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-teal-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-60 whitespace-nowrap"
          >
            {renderingWav ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {renderingWav ? 'Renderizando audio...' : 'Renderizar y descargar WAV'}
          </button>

          <button
            type="button"
            disabled={renderingWav}
            onClick={() => handleRenderAndDownloadWav(false)}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#1F2B46] bg-[#141D32] px-4 text-sm font-medium text-slate-200 hover:border-violet-400/60 hover:text-white disabled:opacity-60 whitespace-nowrap"
          >
            Generar vista previa
          </button>
        </div>

        {wavPreviewUrl && wavInfo && (
          <div className="mt-5 space-y-2 rounded-lg border border-[#1F2B46] bg-[#070B14] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="font-medium text-teal-300">WAV listo y reproducible</span>
              <span className="font-mono tabular-nums">
                {wavInfo.durationSec.toFixed(1)} s · {wavInfo.sizeMb} MB
              </span>
            </div>
            <audio controls src={wavPreviewUrl} className="w-full" />
          </div>
        )}
      </section>
<ChoirPanel />
      <ProtectionPanel project={project} loops={loops} includedTracks={includeTracks} />
      
      {/* Secondary Exports */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5">
          <div>
            <FileMusic className="h-6 w-6 text-violet-400" />
            <h3 className="mt-3 text-sm font-semibold text-white">MIDI multipista (.mid)</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Incluye tempo, compás y pistas separadas de Melodía, Acordes, Bajo y Percusión (canal 10) para abrir en cualquier DAW.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadMidi}
            className="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#1F2B46] bg-[#141D32] px-3 text-xs font-semibold text-white hover:border-violet-400"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar MIDI
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5">
          <div>
            <FileText className="h-6 w-6 text-sky-400" />
            <h3 className="mt-3 text-sm font-semibold text-white">Letra y ficha (.txt)</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Descarga toda tu estructura verso/coro/puente, notas de rimas, progresión de acordes, BPM y tonalidad.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#1F2B46] bg-[#141D32] px-3 text-xs font-semibold text-white hover:border-sky-400"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar TXT
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#1F2B46] bg-[#0E1525] p-5">
          <div>
            <FileJson className="h-6 w-6 text-amber-400" />
            <h3 className="mt-3 text-sm font-semibold text-white">Respaldo editable (.json)</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Guarda una copia completa del proyecto para volver a abrirla y editarla en la Biblioteca en cualquier momento.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#1F2B46] bg-[#141D32] px-3 text-xs font-semibold text-white hover:border-amber-400"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar JSON
          </button>
        </div>
      </div>
    </div>
  );
}
