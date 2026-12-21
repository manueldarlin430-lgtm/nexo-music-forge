import type {
  DrumTrack,
  DrumVoiceId,
  GenrePreset,
  MelodicTrackId,
  MusicProject,
  NoteEvent,
  TrackId,
  TrackMixer,
} from '../types/music';
import { getGenreById } from '../data/genres';
import {
  generateBassTrackFromProgression,
  generateChordTrackFromProgression,
  getScaleMidiFromDegree,
  getStepsPerBar,
  makeNoteId,
} from '../data/theory';
import { DEFAULT_RIGHTS_RECORDS } from '../data/defaultIdeas';

export function buildDrumsFromPreset(
  preset: GenrePreset,
  stepsPerBar: number
): DrumTrack[] {
  const voiceOrder: DrumVoiceId[] = ['kick', 'snare', 'hihat', 'clap', 'perc1', 'perc2'];
  const shortLabels: Record<DrumVoiceId, string> = {
    kick: 'BD',
    snare: 'SD',
    hihat: 'HH',
    clap: 'CP',
    perc1: 'P1',
    perc2: 'P2',
  };
  const defaultVolumes: Record<DrumVoiceId, number> = {
    kick: 0.9,
    snare: 0.78,
    hihat: 0.56,
    clap: 0.68,
    perc1: 0.68,
    perc2: 0.58,
  };

  return voiceOrder.map((id) => {
    const activeSet = new Set(preset.drumPatterns[id] ?? []);
    const accentSet = new Set(preset.drumAccents[id] ?? []);
    const steps = Array.from({ length: stepsPerBar }, (_, i) => ({
      active: activeSet.has(i),
      accent: accentSet.has(i),
    }));
    return {
      id,
      name: preset.drumNames[id] ?? id,
      shortLabel: shortLabels[id],
      pitch: 1,
      volume: defaultVolumes[id],
      muted: false,
      steps,
    };
  });
}

export function buildMelodyFromPreset(
  preset: GenrePreset,
  bars: number
): NoteEvent[] {
  const stepsPerBar = getStepsPerBar(preset.timeSignature);
  const notes: NoteEvent[] = [];

  for (let bar = 0; bar < bars; bar++) {
    const barStart = bar * stepsPerBar;
    const shift = bar === 1 ? 1 : bar === 2 ? -1 : 0;
    preset.melodyPattern.forEach((ev, idx) => {
      if (ev.step >= stepsPerBar) return;
      const deg = Math.max(0, ev.offset + (bar === bars - 1 && idx === preset.melodyPattern.length - 1 ? 0 : shift));
      notes.push({
        id: makeNoteId('ml'),
        midi: getScaleMidiFromDegree(preset.keyRoot, preset.scale, deg, 4),
        startStep: barStart + ev.step,
        durationSteps: Math.max(0.5, ev.dur),
        velocity: ev.vel ?? 0.78,
      });
    });
  }
  return notes;
}

export function createDefaultMixer(
  timbres?: Record<MelodicTrackId, TrackMixer['timbre']>
): Record<TrackId, TrackMixer> {
  return {
    melody: {
      id: 'melody',
      name: 'Melodía',
      volume: 0.76,
      pan: 0.08,
      muted: false,
      solo: false,
      octaveShift: 0,
      durationScale: 1,
      attack: 0.015,
      release: 0.25,
      timbre: timbres?.melody ?? 'pluck',
    },
    chords: {
      id: 'chords',
      name: 'Acordes',
      volume: 0.62,
      pan: -0.14,
      muted: false,
      solo: false,
      octaveShift: 0,
      durationScale: 1,
      attack: 0.025,
      release: 0.42,
      timbre: timbres?.chords ?? 'electric_piano',
    },
    bass: {
      id: 'bass',
      name: 'Bajo',
      volume: 0.82,
      pan: 0,
      muted: false,
      solo: false,
      octaveShift: 0,
      durationScale: 1,
      attack: 0.01,
      release: 0.22,
      timbre: timbres?.bass ?? 'deep_bass',
    },
    drums: {
      id: 'drums',
      name: 'Percusión',
      volume: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      octaveShift: 0,
      durationScale: 1,
      attack: 0.005,
      release: 0.2,
      timbre: 'synth_lead',
    },
  };
}

export function createProjectFromGenre(
  genreId: string,
  options?: { title?: string; customGenre?: string; bars?: number }
): MusicProject {
  const isCustom = genreId === 'custom';
  const preset = getGenreById(isCustom ? 'pop' : genreId);
  const bars = options?.bars ?? 4;
  const stepsPerBar = getStepsPerBar(preset.timeSignature);
  const now = new Date().toISOString();

  const customLabel = (options?.customGenre || '').trim();
  const genreLabel = isCustom ? customLabel || 'Mi propio género' : preset.name;

  return {
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    title: options?.title?.trim() || `Nuevo tema ${genreLabel}`,
    genreId: isCustom ? 'custom' : preset.id,
    genreLabel,
    customGenre: isCustom ? customLabel : '',
    subgenre: isCustom ? 'Estilo libre' : preset.defaultSubgenre,
    bpm: preset.bpm,
    keyRoot: preset.keyRoot,
    scale: preset.scale,
    timeSignature: preset.timeSignature,
    bars,
    mood: preset.mood,
    language: 'Español',
    topic: 'Música original para contenido',
    chordProgression: [...preset.chordProgression],
    notes: {
      melody: buildMelodyFromPreset(preset, bars),
      chords: generateChordTrackFromProgression(
        preset.chordProgression,
        bars,
        preset.timeSignature,
        preset.chordStyle
      ),
      bass: generateBassTrackFromProgression(
        preset.chordProgression,
        bars,
        preset.timeSignature,
        preset.bassStyle
      ),
    },
    drums: buildDrumsFromPreset(preset, stepsPerBar),
    mixer: createDefaultMixer(preset.timbres),
    effects: {
      masterVolume: 0.85,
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
    },
    lyrics: [
      {
        id: makeNoteId('lyr'),
        type: 'verso',
        label: 'Verso 1',
        text: 'Escribe aquí la primera estrofa de tu canción original...\nCada línea puede adaptarse al pulso y ambiente de tu ritmo.',
      },
      {
        id: makeNoteId('lyr'),
        type: 'coro',
        label: 'Coro',
        text: 'Este es el estribillo principal.\nEdita libremente o pide ideas a Gemini en este módulo.',
      },
      {
        id: makeNoteId('lyr'),
        type: 'puente',
        label: 'Puente',
        text: 'Un giro distinto para preparar el regreso del coro.',
      },
    ],
    rhymingNotes: '',
    rights: DEFAULT_RIGHTS_RECORDS.map((r) => ({ ...r, id: makeNoteId('rig') })),
    createdAt: now,
    updatedAt: now,
  };
}

export function applyGenrePresetToProject(
  project: MusicProject,
  genreId: string,
  replaceMelodic = true
): MusicProject {
  const preset = getGenreById(genreId);
  const stepsPerBar = getStepsPerBar(preset.timeSignature);

  return {
    ...project,
    genreId: preset.id,
    genreLabel: preset.name,
    customGenre: '',
    subgenre: preset.defaultSubgenre,
    bpm: preset.bpm,
    keyRoot: preset.keyRoot,
    scale: preset.scale,
    timeSignature: preset.timeSignature,
    mood: preset.mood,
    chordProgression: [...preset.chordProgression],
    drums: buildDrumsFromPreset(preset, stepsPerBar),
    notes: replaceMelodic
      ? {
          melody: buildMelodyFromPreset(preset, project.bars),
          chords: generateChordTrackFromProgression(
            preset.chordProgression,
            project.bars,
            preset.timeSignature,
            preset.chordStyle
          ),
          bass: generateBassTrackFromProgression(
            preset.chordProgression,
            project.bars,
            preset.timeSignature,
            preset.bassStyle
          ),
        }
      : project.notes,
    mixer: replaceMelodic
      ? {
          ...project.mixer,
          melody: { ...project.mixer.melody, timbre: preset.timbres.melody },
          chords: { ...project.mixer.chords, timbre: preset.timbres.chords },
          bass: { ...project.mixer.bass, timbre: preset.timbres.bass },
        }
      : project.mixer,
    updatedAt: new Date().toISOString(),
  };
}

export function resizeDrumsForTimeSignature(
  drums: DrumTrack[],
  stepsPerBar: number
): DrumTrack[] {
  return drums.map((track) => {
    const nextSteps = Array.from({ length: stepsPerBar }, (_, i) => {
      if (i < track.steps.length) return { ...track.steps[i] };
      return { active: false, accent: false };
    });
    return { ...track, steps: nextSteps };
  });
}

export function duplicateProject(project: MusicProject): MusicProject {
  const now = new Date().toISOString();
  const cloned = JSON.parse(JSON.stringify(project)) as MusicProject;
  cloned.id = `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  cloned.title = `${project.title} (copia)`;
  cloned.createdAt = now;
  cloned.updatedAt = now;
  return cloned;
}
