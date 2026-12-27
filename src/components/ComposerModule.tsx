import { useEffect, useMemo, useRef, useState } from 'react';
import { Trash2, Eye, Plus, Minus } from 'lucide-react';
import type { MelodicTrackId, MusicProject, NoteEvent } from '../types/music';
import {
  getStepsPerBar,  getStepDurationSeconds,
  isBlackKey,
  isMidiInScale,
  makeNoteId,
  midiToNoteName,
  trackColor,
} from '../data/theory';
import { audioEngine } from '../audio/engine';

interface ComposerModuleProps {
  project: MusicProject;
  currentStep: number;
  isPlaying: boolean;
  onUpdateProject: (updater: (prev: MusicProject) => MusicProject) => void;
}

const KEYBOARD_NOTES = [
  { key: 'a', offset: 0 },
  { key: 'w', offset: 1 },
  { key: 's', offset: 2 },
  { key: 'e', offset: 3 },
  { key: 'd', offset: 4 },
  { key: 'f', offset: 5 },
  { key: 't', offset: 6 },
  { key: 'g', offset: 7 },
  { key: 'y', offset: 8 },
  { key: 'h', offset: 9 },
  { key: 'u', offset: 10 },
  { key: 'j', offset: 11 },
  { key: 'k', offset: 12 },
];

type DragState =
  | {
      mode: 'move';
      noteId: string;
      startClientX: number;
      startClientY: number;
      origStep: number;
      origMidi: number;
    }
  | {
      mode: 'resize';
      noteId: string;
      startClientX: number;
      origDuration: number;
    };

export function ComposerModule({
  project,
  currentStep,
  isPlaying,
  onUpdateProject,
}: ComposerModuleProps) {
  const [activeTrack, setActiveTrack] = useState<MelodicTrackId>('melody');
  const [activeBar, setActiveBar] = useState(0);
  const [showGhostNotes, setShowGhostNotes] = useState(true);
  const [defaultDuration, setDefaultDuration] = useState(1);
  const [pianoOctave, setPianoOctave] = useState(4);
  const [pressedMidi, setPressedMidi] = useState<number | null>(null); const [isRecordingPiano, setIsRecordingPiano] = useState(false); const [recordedCount, setRecordedCount] = useState(0); const [recordingMessage, setRecordingMessage] = useState(''); const [lastRecordingIds, setLastRecordingIds] = useState<string[]>([]); const recordingRef = useRef<{ startMs: number; startStep: number; stepSeconds: number; stepsPerBar: number; prevBars: number; saved: number; excluded: number; ids: string[] } | null>(null); const activeRecNotesRef = useRef(new Map<string, { midi: number; startMs: number }>());
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  const dragRef = useRef<DragState | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const stepsPerBar = getStepsPerBar(project.timeSignature);
  const clampedBar = Math.min(activeBar, Math.max(0, project.bars - 1));
  const barStartStep = clampedBar * stepsPerBar; const beginRecordedNote=(key:string,midi:number)=>{ if(!recordingRef.current||activeRecNotesRef.current.has(key))return; activeRecNotesRef.current.set(key,{midi,startedAt:performance.now()}); }; const finishRecordedNote=(key:string)=>{ const a=activeRecNotesRef.current.get(key); const r=recordingRef.current; if(!a||!r)return; activeRecNotesRef.current.delete(key); const startStep=r.startStep+Math.max(0,Math.round(((a.startedAt-r.startedAt)/1000)/r.secondsPerStep)); const dur=Math.max(1,Math.round(((performance.now()-a.startedAt)/1000)/r.secondsPerStep)); if(startStep>=16*r.stepsPerBar){ r.excluded+=1; return; } const id=makeNoteId(); r.ids.push(id); r.saved+=1; setRecordedCount(r.saved); const needed=([2,4,8,16].find(b=>startStep+dur<=b*r.stepsPerBar)??16) as MusicProject['bars']; onUpdateProject(prev=>({ ...prev, bars:(Math.max(prev.bars,needed) as MusicProject['bars']), notes:{ ...prev.notes, melody:[...prev.notes.melody,{ id, midi:a.midi, startStep, durationSteps:Math.min(dur,16*r.stepsPerBar-startStep), velocity:0.9 }] }, updatedAt:new Date().toISOString() })); }; const togglePianoRecording=()=>{ if(isRecordingPiano){ [...activeRecNotesRef.current.keys()].forEach(k=>finishRecordedNote(k)); const r=recordingRef.current; setIsRecordingPiano(false); setLastRecordingIds(r?r.ids:[]); setRecordingMessage(`Grabación guardada: ${r?r.saved:0} notas en Melodía. Toca Reproducir para escucharla y Exportar para descargarla en WAV.`+(r&&r.excluded?` ${r.excluded} notas quedaron fuera porque pasan de 16 compases.`:'') ); recordingRef.current=null; } else { recordingRef.current={ startedAt:performance.now(), startStep:barStartStep, secondsPerStep:getStepDurationSeconds(project.bpm,project.timeSignature), stepsPerBar, previousBars:project.bars, saved:0, excluded:0, ids:[] }; activeRecNotesRef.current.clear(); setRecordedCount(0); setLastRecordingIds([]); setRecordingMessage(''); setIsRecordingPiano(true); } }; const undoLastRecording=()=>{ const ids=new Set(lastRecordingIds); if(!ids.size)return; onUpdateProject(prev=>({ ...prev, notes:{ ...prev.notes, melody:prev.notes.melody.filter(n=>!ids.has(n.id)) }, updatedAt:new Date().toISOString() })); setRecordingMessage(`Deshecha la última grabación: se quitaron ${ids.size} notas de Melodía.`); setLastRecordingIds([]); };
  const barEndStep = barStartStep + stepsPerBar;

  // Vertical MIDI range tailored to active track
  const midiRange = useMemo(() => {
    if (activeTrack === 'bass') {
      // C2 (36) to C4 (60)
      return Array.from({ length: 25 }, (_, i) => 60 - i);
    }
    if (activeTrack === 'chords') {
      // C3 (48) to C5 (72)
      return Array.from({ length: 25 }, (_, i) => 72 - i);
    }
    // melody: C4 (60) to C6 (84)
    return Array.from({ length: 25 }, (_, i) => 84 - i);
  }, [activeTrack]);

  const rowHeight = 26;
  const colWidth = 48;
  const gridWidth = stepsPerBar * colWidth;
  const gridHeight = midiRange.length * rowHeight;

  const trackNotes = project.notes[activeTrack];
  const visibleNotes = trackNotes.filter(
    (n) => n.startStep + n.durationSteps > barStartStep && n.startStep < barEndStep
  );

  const ghostNotes = useMemo(() => {
    if (!showGhostNotes) return [];
    const list: Array<{ track: MelodicTrackId; note: NoteEvent }> = [];
    (['melody', 'chords', 'bass'] as MelodicTrackId[]).forEach((t) => {
      if (t === activeTrack) return;
      project.notes[t].forEach((n) => {
        if (n.startStep + n.durationSteps > barStartStep && n.startStep < barEndStep) {
          list.push({ track: t, note: n });
        }
      });
    });
    return list;
  }, [showGhostNotes, activeTrack, project.notes, barStartStep, barEndStep]);

  // Computer keyboard play support for virtual piano
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.repeat) return;
      const mapping = KEYBOARD_NOTES.find((k) => k.key === e.key.toLowerCase());
      if (mapping) {
        const midi = (pianoOctave + 1) * 12 + mapping.offset;
        setPressedMidi(midi);
        beginRecordedNote(`key-${e.key.toLowerCase()}`, midi); audioEngine.previewNote(activeTrack, midi, 0.45);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => { finishRecordedNote(`key-${e.key.toLowerCase()}`); setPressedMidi(null); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [pianoOctave, activeTrack]);

  // Dragging move/resize handlers
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startClientX;

      if (drag.mode === 'move') {
        const dy = e.clientY - drag.startClientY;
        const stepDelta = Math.round(dx / colWidth);
        const pitchDelta = -Math.round(dy / rowHeight);
        const minMidi = midiRange[midiRange.length - 1];
        const maxMidi = midiRange[0];

        const nextStep = Math.max(
          barStartStep,
          Math.min(barEndStep - 0.5, drag.origStep + stepDelta)
        );
        const nextMidi = Math.max(minMidi, Math.min(maxMidi, drag.origMidi + pitchDelta));

        onUpdateProject((prev) => ({
          ...prev,
          notes: {
            ...prev.notes,
            [activeTrack]: prev.notes[activeTrack].map((n) =>
              n.id === drag.noteId ? { ...n, startStep: nextStep, midi: nextMidi } : n
            ),
          },
          updatedAt: new Date().toISOString(),
        }));
      } else {
        const durDelta = Math.round((dx / colWidth) * 2) / 2;
        const nextDur = Math.max(0.5, Math.min(stepsPerBar, drag.origDuration + durDelta));
        onUpdateProject((prev) => ({
          ...prev,
          notes: {
            ...prev.notes,
            [activeTrack]: prev.notes[activeTrack].map((n) =>
              n.id === drag.noteId ? { ...n, durationSteps: nextDur } : n
            ),
          },
          updatedAt: new Date().toISOString(),
        }));
      }
    };

    const handlePointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [activeTrack, barStartStep, barEndStep, midiRange, onUpdateProject, stepsPerBar]);

  const handleGridClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== gridRef.current) return;
    const rect = gridRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const stepInBar = Math.floor(x / colWidth);
    const rowIdx = Math.floor(y / rowHeight);
    if (stepInBar < 0 || stepInBar >= stepsPerBar || rowIdx < 0 || rowIdx >= midiRange.length) {
      return;
    }

    const midi = midiRange[rowIdx];
    const startStep = barStartStep + stepInBar;
    const newNote: NoteEvent = {
      id: makeNoteId(activeTrack.slice(0, 2)),
      midi,
      startStep,
      durationSteps: defaultDuration,
      velocity: 0.78,
    };

    onUpdateProject((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        [activeTrack]: [...prev.notes[activeTrack], newNote],
      },
      updatedAt: new Date().toISOString(),
    }));
    setSelectedNoteId(newNote.id);
    audioEngine.previewNote(activeTrack, midi, 0.35);
  };

  const deleteNote = (noteId: string) => {
    onUpdateProject((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        [activeTrack]: prev.notes[activeTrack].filter((n) => n.id !== noteId),
      },
      updatedAt: new Date().toISOString(),
    }));
    if (selectedNoteId === noteId) setSelectedNoteId(null);
  };

  const clearTrackBar = () => {
    onUpdateProject((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        [activeTrack]: prev.notes[activeTrack].filter(
          (n) => n.startStep < barStartStep || n.startStep >= barEndStep
        ),
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const virtualPianoKeys = useMemo(() => {
    const start = (pianoOctave + 1) * 12;
    return Array.from({ length: 25 }, (_, i) => start + i);
  }, [pianoOctave]);

  const whiteKeys = virtualPianoKeys.filter((m) => !isBlackKey(m));
  const playheadVisible = isPlaying && currentStep >= barStartStep && currentStep < barEndStep;
  const playheadLeft = (currentStep - barStartStep) * colWidth;

  const activeColor = trackColor(activeTrack);
  const selectedNote = trackNotes.find((n) => n.id === selectedNoteId) || null;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 pb-6">
      {/* Header & Track Selector */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#1F2B46] pb-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
            Composer
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Clic en la cuadrícula para añadir notas · Arrastra para mover · Arrastra el borde derecho para cambiar duración · Clic derecho o doble clic para borrar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[#1F2B46] bg-[#0E1525] p-1">
            {(
              [
                { id: 'melody', label: 'Melodía' },
                { id: 'chords', label: 'Acordes' },
                { id: 'bass', label: 'Bajo' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTrack(t.id);
                  setSelectedNoteId(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTrack === t.id
                    ? 'bg-[#1F2B46] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label} ({project.notes[t.id].length})
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowGhostNotes((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              showGhostNotes
                ? 'border-teal-500/50 bg-teal-500/15 text-teal-200'
                : 'border-[#1F2B46] bg-[#0E1525] text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Notas guía
          </button>

          <button
            type="button"
            onClick={clearTrackBar}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1F2B46] bg-[#0E1525] px-3 text-xs font-medium text-slate-300 hover:border-rose-400/60 hover:text-rose-200 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Limpiar compás
          </button>
        </div>
      </div>

      {/* Bar Selector & Note Duration Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-slate-400">Compás:</span>
          {Array.from({ length: Math.min(project.bars, 16) }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActiveBar(i)}
              className={`h-8 min-w-[34px] rounded-md border px-2 font-mono text-xs font-medium tabular-nums transition-colors ${
                clampedBar === i
                  ? 'border-violet-400 bg-violet-600 text-white'
                  : 'border-[#1F2B46] bg-[#0E1525] text-slate-400 hover:text-white'
              }`}
            >
              {i + 1}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
          <label className="flex items-center gap-2">
            <span>Duración nueva nota:</span>
            <select
              value={defaultDuration}
              onChange={(e) => setDefaultDuration(Number(e.target.value))}
              className="rounded-md border border-[#1F2B46] bg-[#0E1525] px-2.5 py-1.5 font-mono text-xs text-white"
            >
              <option value={0.5}>1/2 paso</option>
              <option value={1}>1 paso (1/16)</option>
              <option value={2}>2 pasos (1/8)</option>
              <option value={4}>4 pasos (negra)</option>
              <option value={8}>8 pasos (blanca)</option>
            </select>
          </label>

          {selectedNote && (
            <div className="flex items-center gap-2 rounded-lg border border-[#1F2B46] bg-[#141D32] px-2.5 py-1">
              <span className="font-mono text-teal-300">
                {midiToNoteName(selectedNote.midi, true)} ({selectedNote.durationSteps}p)
              </span>
              <button
                type="button"
                onClick={() => deleteNote(selectedNote.id)}
                className="text-rose-400 hover:text-rose-300"
                title="Eliminar nota seleccionada"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Piano Roll */}
      <div className="overflow-hidden rounded-xl border border-[#1F2B46] bg-[#0B1120]">
        <div className="flex max-h-[430px] overflow-auto">
          {/* Left pitch labels */}
          <div className="sticky left-0 z-20 shrink-0 border-r border-[#1F2B46] bg-[#0E1525]">
            <div className="sticky top-0 z-30 h-7 border-b border-[#1F2B46] bg-[#0B1120] px-2 text-center font-mono text-[10px] leading-7 text-slate-500">
              Nota
            </div>
            {midiRange.map((midi) => {
              const black = isBlackKey(midi);
              const inScale = isMidiInScale(midi, project.keyRoot, project.scale);
              return (
                <button
                  key={midi}
                  type="button"
                  onClick={() => audioEngine.previewNote(activeTrack, midi, 0.35)}
                  style={{ height: rowHeight }}
                  className={`flex w-16 items-center justify-between border-b border-[#162038] px-2 font-mono text-[10px] transition-colors hover:bg-violet-600/30 ${
                    black ? 'bg-[#090E1A] text-slate-400' : 'bg-[#121A2E] text-slate-200'
                  }`}
                >
                  <span>{midiToNoteName(midi, false)}</span>
                  {inScale && (
                    <span className="h-1.5 w-1.5 rounded-full bg-teal-400/70" title="Dentro de la escala" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Right note grid */}
          <div className="relative flex-1" style={{ minWidth: gridWidth }}>
            {/* Step header */}
            <div
              className="sticky top-0 z-10 flex h-7 border-b border-[#1F2B46] bg-[#0B1120]"
              style={{ width: gridWidth }}
            >
              {Array.from({ length: stepsPerBar }, (_, i) => {
                const beatGroup = project.timeSignature === '6/8' ? 2 : 4;
                const isBeat = i % beatGroup === 0;
                return (
                  <div
                    key={i}
                    style={{ width: colWidth }}
                    className={`flex shrink-0 items-center justify-center border-r border-[#162038] font-mono text-[10px] tabular-nums ${
                      isPlaying && currentStep === barStartStep + i
                        ? 'bg-teal-500/20 font-bold text-teal-300'
                        : isBeat
                          ? 'font-semibold text-slate-300'
                          : 'text-slate-600'
                    }`}
                  >
                    {i + 1}
                  </div>
                );
              })}
            </div>

            {/* Interactive cell surface */}
            <div
              ref={gridRef}
              onClick={handleGridClick}
              className="relative cursor-crosshair select-none"
              style={{ width: gridWidth, height: gridHeight }}
            >
              {/* Background rows */}
              {midiRange.map((midi, rIdx) => {
                const inScale = isMidiInScale(midi, project.keyRoot, project.scale);
                const black = isBlackKey(midi);
                return (
                  <div
                    key={midi}
                    className="pointer-events-none absolute left-0 right-0 border-b border-[#162038]"
                    style={{
                      top: rIdx * rowHeight,
                      height: rowHeight,
                      backgroundColor: inScale
                        ? 'rgba(20, 184, 166, 0.045)'
                        : black
                          ? 'rgba(5, 8, 15, 0.55)'
                          : 'transparent',
                    }}
                  />
                );
              })}

              {/* Vertical beat lines */}
              {Array.from({ length: stepsPerBar }, (_, i) => {
                const beatGroup = project.timeSignature === '6/8' ? 2 : 4;
                const isBeat = i % beatGroup === 0;
                return (
                  <div
                    key={i}
                    className="pointer-events-none absolute bottom-0 top-0"
                    style={{
                      left: i * colWidth,
                      width: 1,
                      backgroundColor: isBeat ? '#273659' : '#162038',
                    }}
                  />
                );
              })}

              {/* Ghost notes from other tracks */}
              {ghostNotes.map(({ track, note }) => {
                const rIdx = midiRange.indexOf(note.midi);
                if (rIdx < 0) return null;
                const left = Math.max(0, note.startStep - barStartStep) * colWidth;
                const width = Math.max(12, note.durationSteps * colWidth - 2);
                return (
                  <div
                    key={`g_${track}_${note.id}`}
                    className="pointer-events-none absolute rounded-sm opacity-25"
                    style={{
                      top: rIdx * rowHeight + 4,
                      left,
                      width: Math.min(width, gridWidth - left),
                      height: rowHeight - 8,
                      backgroundColor: trackColor(track),
                    }}
                  />
                );
              })}

              {/* Active track notes */}
              {visibleNotes.map((note) => {
                const rIdx = midiRange.indexOf(note.midi);
                if (rIdx < 0) return null;
                const relStart = note.startStep - barStartStep;
                const left = Math.max(0, relStart) * colWidth;
                const rightClip = Math.min(stepsPerBar, relStart + note.durationSteps);
                const width = Math.max(18, (rightClip - Math.max(0, relStart)) * colWidth - 2);
                const isSelected = selectedNoteId === note.id;

                return (
                  <div
                    key={note.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedNoteId(note.id);
                      audioEngine.previewNote(activeTrack, note.midi, 0.25);
                      dragRef.current = {
                        mode: 'move',
                        noteId: note.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origStep: note.startStep,
                        origMidi: note.midi,
                      };
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      deleteNote(note.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      deleteNote(note.id);
                    }}
                    style={{
                      top: rIdx * rowHeight + 2,
                      left,
                      width,
                      height: rowHeight - 4,
                      backgroundColor: activeColor,
                    }}
                    className={`group absolute flex cursor-grab items-center justify-between overflow-hidden rounded-md px-1.5 text-[10px] font-bold text-slate-950 active:cursor-grabbing ${
                      isSelected ? 'ring-2 ring-white' : ''
                    }`}
                    title={`${midiToNoteName(note.midi, true)} · Doble clic o clic derecho para borrar`}
                  >
                    <span className="truncate">{midiToNoteName(note.midi, false)}</span>
                    {/* Resize handle */}
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedNoteId(note.id);
                        dragRef.current = {
                          mode: 'resize',
                          noteId: note.id,
                          startClientX: e.clientX,
                          origDuration: note.durationSteps,
                        };
                      }}
                      className="h-full w-2.5 shrink-0 cursor-ew-resize rounded-r bg-black/20 hover:bg-black/40"
                      title="Arrastra para cambiar duración"
                    />
                  </div>
                );
              })}

              {/* Synchronized Playhead */}
              {playheadVisible && (
                <div
                  className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-teal-300 shadow-[0_0_8px_#2DD4BF]"
                  style={{ left: playheadLeft }}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Virtual Piano Keyboard */}
      <section className="rounded-xl border border-[#1F2B46] bg-[#0E1525] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">Piano virtual</h2>
            <p className="text-xs text-slate-400">
              Toca con mouse/toque o con las teclas A–K (y W, E, T, Y, U para sostenidos).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPianoOctave((o) => Math.max(2, o - 1))}
              className="rounded-md border border-[#1F2B46] bg-[#141D32] p-1.5 text-slate-300 hover:text-white"
              aria-label="Bajar octava"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-16 text-center font-mono text-xs text-teal-300 tabular-nums">
              Octava {pianoOctave}
            </span>
            <button
              type="button"
              onClick={() => setPianoOctave((o) => Math.min(6, o + 1))}
              className="rounded-md border border-[#1F2B46] bg-[#141D32] p-1.5 text-slate-300 hover:text-white"
              aria-label="Subir octava"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mb-3 flex flex-col gap-2"><button type="button" onClick={togglePianoRecording} className={isRecordingPiano ? 'w-full rounded-xl bg-rose-600 px-5 py-4 text-lg font-bold text-white hover:bg-rose-500' : 'w-full rounded-xl bg-rose-500 px-5 py-4 text-lg font-bold text-white hover:bg-rose-400'}>{isRecordingPiano ? '■ Detener grabación' : '● Grabar piano'}</button>{isRecordingPiano && (<p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">Grabando… toca el piano · {recordedCount} notas grabadas · Se añaden a Melodía desde el compás {clampedBar + 1}, ordenadas al ritmo de {project.bpm} BPM. Si te pasas de compases, extiendo el proyecto hasta 16 compases y te aviso si alguna nota queda fuera.</p>)}{!isRecordingPiano && recordingMessage && (<div className="flex flex-wrap items-center gap-2 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3 py-2 text-sm text-teal-100"><p className="flex-1">{recordingMessage}</p>{lastRecordingIds.length > 0 && (<button type="button" onClick={undoLastRecording} className="rounded-lg border border-teal-400/50 px-3 py-2 font-semibold text-teal-100 hover:bg-teal-500/20">Deshacer grabación</button>)}</div>)}</div><div className="overflow-x-auto pb-1">
          <div className="relative flex h-32 min-w-[600px] select-none overflow-hidden rounded-lg border border-[#1F2B46] bg-[#070B14]">
            {whiteKeys.map((midi) => {
              const pressed = pressedMidi === midi;
              const inScale = isMidiInScale(midi, project.keyRoot, project.scale);
              return (
                <button
                  key={midi}
                  type="button"
                  onPointerDown={(e) => { beginRecordedNote(`pointer-${e.pointerId}`, midi);
                    setPressedMidi(midi);
                    audioEngine.previewNote(activeTrack, midi, 0.55);
                  }}
                  onPointerUp={(e) => { finishRecordedNote(`pointer-${e.pointerId}`); setPressedMidi(null); }} onPointerCancel={(e) => { finishRecordedNote(`pointer-${e.pointerId}`); setPressedMidi(null); }}
                  onPointerLeave={(e) => { if (e.pointerType === 'mouse') { finishRecordedNote(`pointer-${e.pointerId}`); setPressedMidi(null); } }}
                  className={`relative flex flex-1 flex-col items-center justify-end border-r border-slate-300/60 pb-2 text-[10px] font-semibold transition-colors last:border-r-0 ${
                    pressed
                      ? 'bg-teal-300 text-slate-950'
                      : inScale
                        ? 'bg-slate-100 text-slate-800 hover:bg-teal-100'
                        : 'bg-slate-200 text-slate-500 hover:bg-slate-300'
                  }`}
                >
                  <span>{midiToNoteName(midi, false)}</span>
                  {inScale && (
                    <span className="mt-0.5 h-1 w-1 rounded-full bg-violet-600" />
                  )}
                </button>
              );
            })}

            {/* Black keys overlay */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[60%]">
              {whiteKeys.map((midi, idx) => {
                const nextMidi = midi + 1;
                const hasSharp = idx < whiteKeys.length - 1 && isBlackKey(nextMidi);
                const pressed = pressedMidi === nextMidi;
                return (
                  <div key={`bk_${midi}`} className="relative flex-1">
                    {hasSharp && (
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          beginRecordedNote(`pointer-${e.pointerId}`, nextMidi); setPressedMidi(nextMidi);
                          audioEngine.previewNote(activeTrack, nextMidi, 0.55);
                        }}
                        onPointerUp={(e) => { finishRecordedNote(`pointer-${e.pointerId}`); setPressedMidi(null); }} onPointerCancel={(e) => { finishRecordedNote(`pointer-${e.pointerId}`); setPressedMidi(null); }}
                        onPointerLeave={(e) => { if (e.pointerType === 'mouse') { finishRecordedNote(`pointer-${e.pointerId}`); setPressedMidi(null); } }}
                        className={`pointer-events-auto absolute right-[-30%] top-0 z-10 h-full w-[60%] rounded-b-md border border-slate-950 transition-colors ${
                          pressed
                            ? 'bg-violet-500'
                            : 'bg-[#0E1525] hover:bg-violet-900'
                        }`}
                        aria-label={midiToNoteName(nextMidi, true)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
