import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileAudio,
  Gauge,
  Layers,
  Music,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type { ModuleId, MusicProject } from '../types/music';
import { WORLD_GENRES } from '../data/genres'; import PersonalAgent from './PersonalAgent';
import {
  analysisSummary,
  analyzeAudioFile,
  analyzeDescription,
  analyzeProject,
  melodyPreview,
  rebuildProject,
  type MusicAnalysis,
  type RebuildMode,
} from '../utils/musicIntelligence';

interface Props {
  project: MusicProject;
  onApplyProject: (project: MusicProject) => void;
  onNavigate: (module: ModuleId) => void; onUpdateProject: (updater: (prev: MusicProject) => MusicProject) => void; onPlayPause: () => void; isPlaying: boolean; onSave: () => void;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

function ConfidenceBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs text-white/60">
        <span>{label}</span>
        <span className="font-semibold text-white">{pct(value)}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400" style={{ width: pct(value) }} />
      </div>
    </div>
  );
}

function StatCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/45">{label}</p>
      <p className="mt-1 text-2xl font-black text-white">{value}</p>
      <p className="mt-1 text-xs leading-relaxed text-white/55">{detail}</p>
    </div>
  );
}

export default function MusicIntelligence({ project, onApplyProject, onNavigate, onUpdateProject, onPlayPause, isPlaying, onSave }: Props) {
  const [analysis, setAnalysis] = useState<MusicAnalysis | null>(null);
  const [description, setDescription] = useState('');
  const [fileName, setFileName] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [applied, setApplied] = useState('');
  const [genreId, setGenreId] = useState(WORLD_GENRES[0]?.id || '');
  const [mode, setMode] = useState<RebuildMode>('fiel');
  const [transpose, setTranspose] = useState(0);
  const [bars, setBars] = useState(8);
  const inputRef = useRef<HTMLInputElement>(null);

  const melodyCount = useMemo(
    () => analysis?.bars.reduce((sum, bar) => sum + bar.melody.length, 0) || 0,
    [analysis],
  );
  const drumHits = useMemo(
    () => analysis ? Object.values(analysis.drumPattern).reduce((sum, steps) => sum + steps.length, 0) : 0,
    [analysis],
  );

  const acceptAnalysis = (result: MusicAnalysis) => {
    setAnalysis(result);
    setApplied('');
    if (result.genreSuggestions[0]) setGenreId(result.genreSuggestions[0].id);
    setBars(result.bars.length >= 16 ? 16 : result.bars.length >= 8 ? 8 : 4);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setApplied('');
    setFileName(file.name);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(URL.createObjectURL(file));
    setBusy(true);
    setProgress(0);
    try {
      const result = await analyzeAudioFile(file, (value, label) => {
        setProgress(value);
        setStage(label);
      });
      acceptAnalysis(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo decodificar ese audio. Prueba MP3, WAV, M4A u OGG.');
    } finally {
      setBusy(false);
    }
  };

  const handleDescription = () => {
    setError('');
    try {
      acceptAnalysis(analyzeDescription(description));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo interpretar la descripción.');
    }
  };

  const applyRebuild = (destination?: ModuleId) => {
    if (!analysis) return;
    const rebuilt = rebuildProject(analysis, { genreId, mode, transpose, bars });
    onApplyProject(rebuilt);
    setApplied(`Proyecto rearmado: ${rebuilt.title} · ${rebuilt.bpm} BPM · ${rebuilt.keyRoot} ${rebuilt.scale} · ${rebuilt.bars} compases editables.`);
    if (destination) onNavigate(destination);
  };

  const downloadAnalysis = () => {
    if (!analysis) return;
    const blob = new Blob([JSON.stringify({ summary: analysisSummary(analysis), analysis }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nexo-music-intelligence-analisis.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const modeCards: Array<{ id: RebuildMode; title: string; text: string }> = [
    { id: 'fiel', title: '1 · Fiel', text: 'Rearma acordes, melodía, bajo y ritmo detectados, compás por compás.' },
    { id: 'inspirado', title: '2 · Inspirado', text: 'Conserva el motivo y la armonía principal con el sonido del género elegido.' },
    { id: 'transformado', title: '3 · Transformado', text: 'Convierte la idea al género, tempo, compás y patrón del estilo elegido.' },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 text-white sm:p-6 lg:p-8"><PersonalAgent project={project} onApplyProject={onApplyProject} onNavigate={onNavigate} onUpdateProject={onUpdateProject} onPlayPause={onPlayPause} isPlaying={isPlaying} onSave={onSave} />
      <header className="overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-br from-violet-600/25 via-white/[0.04] to-cyan-500/15 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.28em] text-cyan-300">
              <Sparkles className="h-4 w-4" /> Agente integrado · Gratis · Sin subir tu audio
            </p>
            <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">NEXO MUSIC INTELLIGENCE</h1>
            <p className="mt-3 text-sm leading-relaxed text-white/70 sm:text-base">
              Sube cualquier música o descríbela. El agente la descompone en tempo, compás, tonalidad,
              acordes, melodía, bajo, percusión, secciones y energía; después la arma de nuevo como un
              proyecto editable dentro de NEXO MUSIC FORGE.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/25 px-4 py-3 text-sm">
            <p className="font-bold text-emerald-300">100% local</p>
            <p className="text-white/55">Web Audio API + reglas musicales</p>
            <p className="text-white/55">Sin claves API ni servicios pagos</p>
          </div>
        </div>
      </header>

      <section className="grid gap-5 lg:grid-cols-2">
        <div
          className="rounded-3xl border border-dashed border-cyan-300/35 bg-white/[0.03] p-6"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); void handleFile(event.dataTransfer.files[0]); }}
        >
          <h2 className="flex items-center gap-2 text-xl font-black"><FileAudio className="h-5 w-5 text-cyan-300" /> A · Desarmar una canción</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/60">Arrastra un MP3, WAV, M4A, OGG o FLAC. Para mantenerlo rápido, analiza hasta los primeros 3 minutos en tu navegador.</p>
          <input
            ref={inputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
            className="hidden"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-cyan-400 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" /> {busy ? 'Descomponiendo…' : 'Subir música y descomponerla'}
          </button>
          {fileName && <p className="mt-3 truncate text-sm text-white/65">{fileName}</p>}
          {audioUrl && <audio controls src={audioUrl} className="mt-4 w-full" />}
          {busy && (
            <div className="mt-5">
              <div className="flex justify-between text-xs text-white/60"><span>{stage}</span><span>{progress}%</span></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
          <h2 className="flex items-center gap-2 text-xl font-black"><Wand2 className="h-5 w-5 text-violet-300" /> B · Describirla o usar el proyecto</h2>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            placeholder="Ej.: bachata romántica triste a 128 BPM en re menor, guitarra y bongó, coro fuerte…"
            className="mt-4 w-full rounded-2xl border border-white/10 bg-black/30 p-4 text-sm text-white outline-none placeholder:text-white/35 focus:border-violet-400/60"
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={handleDescription} className="rounded-full bg-violet-500 px-5 py-3 text-sm font-black transition hover:bg-violet-400">
              Descomponer descripción
            </button>
            <button
              type="button"
              onClick={() => acceptAnalysis(analyzeProject(project))}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-sm font-bold transition hover:bg-white/10"
            >
              <Layers className="h-4 w-4" /> Desarmar proyecto actual
            </button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-white/45">Proyecto abierto: {project.title} · {project.bpm} BPM · {project.keyRoot} {project.scale}</p>
        </div>
      </section>

      {error && (
        <div className="flex gap-3 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /> {error}
        </div>
      )}

      {!analysis && !busy && (
        <section className="grid gap-4 md:grid-cols-3">
          {['1 · Escucha y separa capas', '2 · Explica con confianza', '3 · Rearma editable'].map((title, index) => (
            <div key={title} className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-lg font-black">{title}</p>
              <p className="mt-2 text-sm leading-relaxed text-white/55">
                {index === 0 && 'FFT, croma, onsets y autocorrelación detectan ritmo, armonía, bajo, melodía y percusión por compás.'}
                {index === 1 && 'Cada resultado muestra confianza para que Daniel sepa qué es sólido y qué conviene corregir a oído.'}
                {index === 2 && 'El resultado entra al Composer, Rhythm Engine y Exportar: notas, acordes, bajo y batería editables.'}
              </p>
            </div>
          ))}
        </section>
      )}

      {analysis && (
        <>
          <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.24em] text-cyan-300">Descomposición lista</p>
                <h2 className="mt-2 max-w-3xl text-2xl font-black sm:text-3xl">{analysis.title}</h2>
                <p className="mt-1 text-sm text-white/55">Duración {fmtTime(analysis.durationSec)} · {analysis.bars.length} compases analizados · fuente: {analysis.source}</p>
              </div>
              <button type="button" onClick={downloadAnalysis} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm font-bold hover:bg-white/10">
                <Download className="h-4 w-4" /> Descargar análisis JSON
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Tempo" value={`${analysis.bpm} BPM`} detail={`Compás ${analysis.timeSignature} · confianza ${pct(analysis.bpmConfidence)}`} />
              <StatCard label="Tonalidad" value={`${analysis.keyRoot} ${analysis.scale}`} detail={`Confianza ${pct(analysis.keyConfidence)} · energía ${pct(analysis.energy)}`} />
              <StatCard label="Capas" value={`${melodyCount} notas`} detail={`${drumHits} golpes de percusión por patrón · bajo y acordes por compás`} />
              <StatCard label="Timbre / mezcla" value={analysis.brightness} detail={`Estéreo ${pct(analysis.stereoWidth)} · rango dinámico aprox. ${analysis.dynamicRangeDb} dB`} />
            </div>

            <div className="mt-6 grid gap-5 lg:grid-cols-3">
              <ConfidenceBar label="Confianza general" value={analysis.overallConfidence} />
              <ConfidenceBar label="Tempo y compás" value={analysis.bpmConfidence} />
              <ConfidenceBar label="Tonalidad y escala" value={analysis.keyConfidence} />
            </div>

            <div className="mt-6 grid gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <h3 className="flex items-center gap-2 font-black"><Music className="h-4 w-4 text-violet-300" /> Melodía detectada</h3>
                <p className="mt-2 break-words text-sm leading-relaxed text-white/65">{melodyPreview(analysis) || 'Sin notas dominantes claras; al rearmar se crea una línea guía en la tonalidad.'}</p>
                <h3 className="mt-5 font-black">Géneros cercanos</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {analysis.genreSuggestions.map((genre) => (
                    <button key={genre.id} type="button" onClick={() => setGenreId(genre.id)} className="rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3 py-1.5 text-xs font-bold text-cyan-100 hover:bg-cyan-400/20">
                      {genre.name} · {pct(genre.score)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <h3 className="flex items-center gap-2 font-black"><Gauge className="h-4 w-4 text-cyan-300" /> Estructura y energía</h3>
                <div className="mt-3 space-y-2">
                  {analysis.sections.map((section) => (
                    <div key={`${section.label}-${section.startBar}`} className="flex items-center gap-3 text-sm">
                      <span className="w-24 shrink-0 font-bold">{section.label}</span>
                      <span className="w-28 shrink-0 text-white/50">comp. {section.startBar}–{section.endBar}</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                        <span className="block h-full bg-gradient-to-r from-violet-500 to-cyan-400" style={{ width: pct(section.energy) }} />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-white/[0.06] text-xs uppercase tracking-wider text-white/50">
                  <tr><th className="p-3">Compás</th><th className="p-3">Tiempo</th><th className="p-3">Acorde</th><th className="p-3">Confianza</th><th className="p-3">Melodía</th><th className="p-3">Energía</th><th className="p-3">Percusión</th></tr>
                </thead>
                <tbody>
                  {analysis.bars.slice(0, 16).map((bar) => (
                    <tr key={bar.bar} className="border-t border-white/[0.06] text-white/70">
                      <td className="p-3 font-bold text-white">{bar.bar}</td>
                      <td className="p-3">{fmtTime(bar.startSec)}</td>
                      <td className="p-3 text-lg font-black text-cyan-200">{bar.chord}</td>
                      <td className="p-3">{pct(bar.chordConfidence)}</td>
                      <td className="p-3">{bar.melody.length} notas</td>
                      <td className="p-3">{pct(bar.energy)}</td>
                      <td className="p-3">{Object.values(bar.drumHits).reduce((sum, steps) => sum + steps.length, 0)} golpes</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {analysis.bars.length > 16 && <p className="mt-2 text-xs text-white/45">Se muestran 16 compases; el análisis completo está en el JSON descargable.</p>}
            <ul className="mt-4 space-y-1 text-xs leading-relaxed text-white/45">
              {analysis.notes.map((note) => <li key={note}>• {note}</li>)}
            </ul>
          </section>

          <section className="rounded-3xl border border-violet-400/25 bg-gradient-to-br from-violet-600/15 to-cyan-500/10 p-6">
            <h2 className="flex items-center gap-2 text-2xl font-black"><SlidersHorizontal className="h-6 w-6 text-violet-300" /> Armarla de nuevo</h2>
            <p className="mt-2 text-sm text-white/60">Elige cómo reconstruirla. Al aplicar, reemplaza el proyecto abierto por una versión editable y guardable en la Biblioteca.</p>
            <div className="mt-5 grid gap-3 md:grid-cols-3">
              {modeCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setMode(card.id)}
                  className={`rounded-2xl border p-4 text-left transition ${mode === card.id ? 'border-cyan-300/70 bg-cyan-400/15' : 'border-white/10 bg-black/20 hover:bg-white/[0.06]'}`}
                >
                  <span className="font-black">{card.title}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-white/60">{card.text}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <label className="text-sm font-bold text-white/70">
                Género / sonido
                <select value={genreId} onChange={(event) => setGenreId(event.target.value)} className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950 p-3 text-white outline-none focus:border-cyan-300/60">
                  {WORLD_GENRES.map((genre) => <option key={genre.id} value={genre.id}>{genre.name} · {genre.bpm} BPM</option>)}
                </select>
              </label>
              <label className="text-sm font-bold text-white/70">
                Transponer
                <select value={transpose} onChange={(event) => setTranspose(Number(event.target.value))} className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950 p-3 text-white outline-none focus:border-cyan-300/60">
                  {Array.from({ length: 13 }, (_, i) => i - 6).map((value) => (
                    <option key={value} value={value}>{value === 0 ? 'Tonalidad original' : `${value > 0 ? '+' : ''}${value} semitonos`}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-bold text-white/70">
                Largo editable
                <select value={bars} onChange={(event) => setBars(Number(event.target.value))} className="mt-2 w-full rounded-xl border border-white/10 bg-slate-950 p-3 text-white outline-none focus:border-cyan-300/60">
                  <option value={4}>4 compases</option>
                  <option value={8}>8 compases</option>
                  <option value={16}>16 compases</option>
                </select>
              </label>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={() => applyRebuild('composer')} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 px-6 py-3 text-sm font-black text-white shadow-lg shadow-violet-900/40 transition hover:brightness-110">
                <RefreshCw className="h-4 w-4" /> Rearmar y abrir en Composer
              </button>
              <button type="button" onClick={() => applyRebuild()} className="rounded-full border border-white/20 px-6 py-3 text-sm font-bold hover:bg-white/10">
                Rearmar sin salir del agente
              </button>
              <button type="button" onClick={() => applyRebuild('export')} className="rounded-full border border-cyan-300/35 px-6 py-3 text-sm font-bold text-cyan-100 hover:bg-cyan-400/10">
                Rearmar e ir a Exportar
              </button>
            </div>
            {applied && (
              <div className="mt-5 flex gap-3 rounded-2xl border border-emerald-300/30 bg-emerald-400/10 p-4 text-sm text-emerald-100">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /> {applied}
              </div>
            )}
            <p className="mt-4 text-xs leading-relaxed text-white/45">
              Honestidad del agente: en una mezcla terminada no promete stems perfectos de voz/instrumentos sin modelos pesados;
              entrega una reconstrucción musical editable de armonía, melodía, bajo y ritmo que puedes corregir nota por nota.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
