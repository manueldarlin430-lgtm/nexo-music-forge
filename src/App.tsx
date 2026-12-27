import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Save, Check } from 'lucide-react';
import type { FutureIdea, ModuleId, MusicProject } from './types/music';
import { audioEngine, type TransportSnapshot } from './audio/engine';
import {
  deleteProjectFromDb,
  getLastActiveProjectId,
  loadAllProjects,
  loadFutureIdeas,
  saveFutureIdeas,
  saveProjectToDb,
  setLastActiveProjectId,
} from './storage/db';
import {
  applyGenrePresetToProject,
  createProjectFromGenre,
  duplicateProject,
  resizeDrumsForTimeSignature,
} from './utils/projectFactory';
import { getStepsPerBar } from './data/theory';
import { Sidebar, STUDIO_MODULES } from './components/Sidebar';
import { TransportBar } from './components/TransportBar';
import { HomeModule } from './components/HomeModule'; import MusicIntelligence from './components/MusicIntelligence';
import { ComposerModule } from './components/ComposerModule';
import { RhythmModule } from './components/RhythmModule';
import { ChordMelodyModule } from './components/ChordMelodyModule';
import { LyricLabModule } from './components/LyricLabModule';
import { InstrumentMixerModule } from './components/InstrumentMixerModule';
import { LibraryModule } from './components/LibraryModule';
import { ExportModule } from './components/ExportModule';
import { RightsModule } from './components/RightsModule';
import { IdeasModule } from './components/IdeasModule';

export default function App() {
  const [ready, setReady] = useState(false);
  const [projects, setProjects] = useState<MusicProject[]>([]);
  const [activeProject, setActiveProject] = useState<MusicProject>(() =>
    createProjectFromGenre('bachata', { title: 'Mi primera canción' })
  );
  const [ideas, setIdeas] = useState<FutureIdea[]>([]);
  const [activeModule, setActiveModule] = useState<ModuleId>('inicio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [savedIndicator, setSavedIndicator] = useState(false);

  const [loop, setLoop] = useState(true);
  const [metronome, setMetronome] = useState(false);
  const [transport, setTransport] = useState<TransportSnapshot>({
    isPlaying: false,
    currentStep: 0,
    totalSteps: 64,
    progress: 0,
    elapsedSeconds: 0,
    totalSeconds: 30,
  });

  const autoSaveTimerRef = useRef<number | null>(null);

  // Load persisted projects and ideas on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      const loaded = await loadAllProjects();
      const loadedIdeas = loadFutureIdeas();
      if (!mounted) return;

      if (loaded.length > 0) {
        const lastId = getLastActiveProjectId();
        const selected = loaded.find((p) => p.id === lastId) || loaded[0];
        setProjects(loaded);
        setActiveProject(selected);
      } else {
        const initial = createProjectFromGenre('bachata', {
          title: 'Atardecer en Bachata',
        });
        await saveProjectToDb(initial);
        if (!mounted) return;
        setProjects([initial]);
        setActiveProject(initial);
      }
      setIdeas(loadedIdeas);
      setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Connect audio engine callbacks once
  useEffect(() => {
    audioEngine.setCallbacks((snap) => {
      setTransport(snap);
    });
    return () => {
      audioEngine.stop();
    };
  }, []);

  // Keep engine synced with active project, loop, and metronome
  useEffect(() => {
    audioEngine.updateProject(activeProject);
  }, [activeProject]);

  useEffect(() => {
    audioEngine.setLoop(loop);
  }, [loop]);

  useEffect(() => {
    audioEngine.setMetronome(metronome);
  }, [metronome]);

  // Spacebar toggles play/pause when not typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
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
      e.preventDefault();
      if (transport.isPlaying) {
        audioEngine.pause();
      } else {
        audioEngine.play();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transport.isPlaying]);

  const persistProject = useCallback(async (proj: MusicProject, showFlash = false) => {
    await saveProjectToDb(proj);
    setProjects((prev) => {
      const idx = prev.findIndex((p) => p.id === proj.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = proj;
        next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        return next;
      }
      return [proj, ...prev];
    });
    if (showFlash) {
      setSavedIndicator(true);
      window.setTimeout(() => setSavedIndicator(false), 1800);
    }
  }, []);

  const updateActiveProject = useCallback(
    (updater: (prev: MusicProject) => MusicProject) => {
      setActiveProject((prev) => {
        const rawNext = updater(prev);
        // Ensure drums resize when time signature changes
        const next =
          rawNext.timeSignature !== prev.timeSignature
            ? {
                ...rawNext,
                drums: resizeDrumsForTimeSignature(
                  rawNext.drums,
                  getStepsPerBar(rawNext.timeSignature)
                ),
              }
            : rawNext;

        if (autoSaveTimerRef.current !== null) {
          window.clearTimeout(autoSaveTimerRef.current);
        }
        autoSaveTimerRef.current = window.setTimeout(() => {
          void persistProject(next, false);
        }, 450);

        return next;
      });
    },
    [persistProject]
  );

  const handleManualSave = () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    void persistProject({ ...activeProject, updatedAt: new Date().toISOString() }, true);
  };

  const handleApplyGenre = (genreId: string, replaceMelodic: boolean) => {
    updateActiveProject((prev) => applyGenrePresetToProject(prev, genreId, replaceMelodic));
  };

  const handleCreateNewFromGenre = async (
    genreId: string,
    title?: string,
    customGenre?: string
  ) => {
    audioEngine.stop();
    const fresh = createProjectFromGenre(genreId, { title, customGenre });
    setActiveProject(fresh);
    setLastActiveProjectId(fresh.id);
    await persistProject(fresh, true);
  };

  const handleOpenProject = (id: string) => {
    const found = projects.find((p) => p.id === id);
    if (!found) return;
    audioEngine.stop();
    setActiveProject(found);
    setLastActiveProjectId(found.id);
    setActiveModule('composer');
  };

  const handleDuplicateProject = async (proj: MusicProject) => {
    const copy = duplicateProject(proj);
    await persistProject(copy, true);
  };

  const handleRenameProject = async (id: string, title: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const updated = { ...target, title, updatedAt: new Date().toISOString() };
    await persistProject(updated, true);
    if (activeProject.id === id) {
      setActiveProject(updated);
    }
  };

  const handleDeleteProject = async (id: string) => {
    await deleteProjectFromDb(id);
    const remaining = projects.filter((p) => p.id !== id);
    if (remaining.length === 0) {
      const fresh = createProjectFromGenre('pop', { title: 'Nuevo proyecto' });
      await persistProject(fresh, false);
      setActiveProject(fresh);
    } else {
      setProjects(remaining);
      if (activeProject.id === id) {
        audioEngine.stop();
        setActiveProject(remaining[0]);
        setLastActiveProjectId(remaining[0].id);
      }
    }
  };

  const handleImportProject = async (imported: MusicProject) => {
    audioEngine.stop();
    setActiveProject(imported);
    setLastActiveProjectId(imported.id);
    await persistProject(imported, true);
  };

  const handleChangeIdeas = (next: FutureIdea[]) => {
    setIdeas(next);
    saveFutureIdeas(next);
  };

  const handlePlayPause = () => {
    if (transport.isPlaying) {
      audioEngine.pause();
    } else {
      audioEngine.play();
    }
  };

  const currentModuleMeta = STUDIO_MODULES.find((m) => m.id === activeModule);

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#070B14] text-sm text-slate-400">
        Preparando estudio NEXO MUSIC FORGE...
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#070B14] text-slate-100">
      <Sidebar
        activeModule={activeModule}
        onSelect={setActiveModule}
        project={activeProject}
        isOpenMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Right column: header + main viewport + bottom transport */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean 3-zone top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#1F2B46] bg-[#0B1120] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-300 hover:bg-[#141D32] hover:text-white lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate font-display text-sm font-semibold text-white whitespace-nowrap">
              {currentModuleMeta?.label || 'Estudio'}
            </span>
          </div>

          <div className="hidden items-center gap-2 text-xs text-slate-400 md:flex tabular-nums whitespace-nowrap">
            <span>{activeProject.genreLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{activeProject.bpm} BPM</span>
            <span aria-hidden="true">·</span>
            <span>{activeProject.timeSignature}</span>
          </div>

          <button
            type="button"
            onClick={handleManualSave}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              savedIndicator
                ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                : 'bg-violet-600 text-white hover:bg-violet-500'
            }`}
          >
            {savedIndicator ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Guardado
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                Guardar
              </>
            )}
          </button>
        </header>

        {/* Main central workspace */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          {activeModule === 'intelligence' && (<MusicIntelligence project={activeProject} onApplyProject={(p) => { void handleImportProject(p); }} onNavigate={setActiveModule} onUpdateProject={updateActiveProject} onPlayPause={handlePlayPause} isPlaying={transport.isPlaying} onSave={handleManualSave} />)} {activeModule === 'inicio' && (<div className="mx-auto w-full max-w-7xl p-4 pb-0 sm:p-6 sm:pb-0 lg:p-8 lg:pb-0"><button type="button" onClick={() => setActiveModule('intelligence')} className="w-full rounded-2xl bg-fuchsia-600 px-6 py-5 text-left text-white shadow-lg hover:bg-fuchsia-500"><span className="block text-2xl font-bold">🎼 Mi agente compositor</span><span className="mt-1 block text-base text-fuchsia-100">Dile qué música quieres que te componga: bachata, merengue, cristiana, música para tu video…</span></button></div>)} {activeModule === 'inicio' && (
            <HomeModule
              project={activeProject}
              onUpdateProject={updateActiveProject}
              onApplyGenre={handleApplyGenre}
              onCreateNewFromGenre={handleCreateNewFromGenre}
              onNavigate={setActiveModule}
              onPlayPreview={() => {
                if (!transport.isPlaying) audioEngine.play();
                else audioEngine.pause();
              }}
            />
          )}

          {activeModule === 'composer' && (
            <ComposerModule
              project={activeProject}
              currentStep={transport.currentStep}
              isPlaying={transport.isPlaying}
              onUpdateProject={updateActiveProject}
            />
          )}

          {activeModule === 'rhythm' && (
            <RhythmModule
              project={activeProject}
              currentStep={transport.currentStep}
              isPlaying={transport.isPlaying}
              onUpdateProject={updateActiveProject}
              onApplyGenre={handleApplyGenre}
            />
          )}

          {activeModule === 'chords' && (
            <ChordMelodyModule
              project={activeProject}
              onUpdateProject={updateActiveProject}
            />
          )}

          {activeModule === 'lyrics' && (
            <LyricLabModule
              project={activeProject}
              onUpdateProject={updateActiveProject}
            />
          )}

          {activeModule === 'instruments' && (
            <InstrumentMixerModule
              project={activeProject}
              onUpdateProject={updateActiveProject}
            />
          )}

          {activeModule === 'library' && (
            <LibraryModule
              projects={projects}
              activeProjectId={activeProject.id}
              onOpenProject={handleOpenProject}
              onDuplicateProject={handleDuplicateProject}
              onRenameProject={handleRenameProject}
              onDeleteProject={handleDeleteProject}
              onImportProject={handleImportProject}
              onCreateNew={() => void handleCreateNewFromGenre(activeProject.genreId)}
            />
          )}

          {activeModule === 'export' && <ExportModule project={activeProject} />}

          {activeModule === 'rights' && (
            <RightsModule
              project={activeProject}
              onUpdateProject={updateActiveProject}
            />
          )}

          {activeModule === 'ideas' && (
            <IdeasModule ideas={ideas} onChangeIdeas={handleChangeIdeas} />
          )}
        </main>

        {/* Bottom fixed transport bar */}
        <TransportBar
          project={activeProject}
          transport={transport}
          loop={loop}
          metronome={metronome}
          onPlayPause={handlePlayPause}
          onStop={() => audioEngine.stop()}
          onToggleLoop={() => setLoop((v) => !v)}
          onToggleMetronome={() => setMetronome((v) => !v)}
          onBpmChange={(bpm) =>
            updateActiveProject((prev) => ({
              ...prev,
              bpm,
              updatedAt: new Date().toISOString(),
            }))
          }
          onMasterVolumeChange={(vol) =>
            updateActiveProject((prev) => ({
              ...prev,
              effects: { ...prev.effects, masterVolume: vol },
              updatedAt: new Date().toISOString(),
            }))
          }
          onSeekStep={(step) => audioEngine.seekToStep(step)}
        />
      </div>
    </div>
  );
}
