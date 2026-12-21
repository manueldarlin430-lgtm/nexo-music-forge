import type {
  KeyRoot,
  ScaleType,
  TimeSignature,
  NoteEvent,
  MelodicTrackId,
} from '../types/music';

export const KEY_ROOTS: KeyRoot[] = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

export const KEY_ROOT_SPANISH: Record<KeyRoot, string> = {
  C: 'Do (C)',
  'C#': 'Do# / Reb (C#)',
  D: 'Re (D)',
  'D#': 'Re# / Mib (D#)',
  E: 'Mi (E)',
  F: 'Fa (F)',
  'F#': 'Fa# / Solb (F#)',
  G: 'Sol (G)',
  'G#': 'Sol# / Lab (G#)',
  A: 'La (A)',
  'A#': 'La# / Sib (A#)',
  B: 'Si (B)',
};

export const SCALE_DEFINITIONS: Record<
  ScaleType,
  { name: string; intervals: number[]; description: string }
> = {
  mayor: {
    name: 'Mayor',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    description: 'Brillante, alegre y abierta. Base de pop, merengue, cumbia y música infantil.',
  },
  menor: {
    name: 'Menor natural',
    intervals: [0, 2, 3, 5, 7, 8, 10],
    description: 'Emotiva, nostálgica y moderna. Ideal para reguetón, bachata, hip hop y lo-fi.',
  },
  menor_armonica: {
    name: 'Menor armónica',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    description: 'Tensa y dramática con séptima sensible. Muy usada en salsa, clásica y cine.',
  },
  dorica: {
    name: 'Dórica',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    description: 'Menor con sexta luminosa. Clásica en jazz, afrobeat, funk y rock latino.',
  },
  frigia: {
    name: 'Frigia (Flamenco)',
    intervals: [0, 1, 3, 5, 7, 8, 10],
    description: 'Carácter español, misterioso y apasionado. Esencial en flamenco y trap oscuro.',
  },
  pentatonica_mayor: {
    name: 'Pentatónica mayor',
    intervals: [0, 2, 4, 7, 9],
    description: 'Cinco notas muy cantables y luminosas. Excelente para country, pop y K-pop.',
  },
  pentatonica_menor: {
    name: 'Pentatónica menor',
    intervals: [0, 3, 5, 7, 10],
    description: 'Directa y expresiva. Perfecta para rock, dembow, hip hop y melodías vocales.',
  },
  hijaz: {
    name: 'Hijaz (Árabe)',
    intervals: [0, 1, 4, 5, 7, 8, 10],
    description: 'Segunda aumentada icónica de Oriente Medio, Bollywood y flamenco oriental.',
  },
  blues: {
    name: 'Blues',
    intervals: [0, 3, 5, 6, 7, 10],
    description: 'Agrega la nota de blues (b5) para un sabor con alma y swing.',
  },
};

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_SOLFEGE = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number, useSolfege = false): string {
  const octave = Math.floor(midi / 12) - 1;
  const idx = ((midi % 12) + 12) % 12;
  const name = useSolfege ? NOTE_NAMES_SOLFEGE[idx] : NOTE_NAMES_SHARP[idx];
  return `${name}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  const idx = ((midi % 12) + 12) % 12;
  return idx === 1 || idx === 3 || idx === 6 || idx === 8 || idx === 10;
}

export function keyRootToPitchClass(root: KeyRoot): number {
  return NOTE_NAMES_SHARP.indexOf(root);
}

export function getStepsPerBar(timeSignature: TimeSignature): number {
  if (timeSignature === '3/4') return 12;
  if (timeSignature === '6/8') return 12;
  return 16;
}

export function getBeatsPerBar(timeSignature: TimeSignature): number {
  if (timeSignature === '3/4') return 3;
  if (timeSignature === '6/8') return 6;
  return 4;
}

export function getStepDurationSeconds(bpm: number, timeSignature: TimeSignature): number {
  // 4/4: 16 steps = 4 quarter notes (each step is a 16th note)
  // 3/4: 12 steps = 3 quarter notes (each step is a 16th note)
  // 6/8: 12 steps = 6 eighth notes (each step is a 16th note)
  const safeBpm = Math.max(40, Math.min(240, bpm || 120));
  const beatSeconds = 60 / safeBpm;
  if (timeSignature === '6/8') {
    return beatSeconds / 4; // quarter = bpm, two 8th-note steps per eighth => 16th note grid
  }
  return beatSeconds / 4;
}

export function getScalePitchClasses(root: KeyRoot, scale: ScaleType): number[] {
  const rootPc = keyRootToPitchClass(root);
  return SCALE_DEFINITIONS[scale].intervals.map((i) => (rootPc + i) % 12);
}

export function isMidiInScale(midi: number, root: KeyRoot, scale: ScaleType): boolean {
  const pcs = getScalePitchClasses(root, scale);
  return pcs.includes(((midi % 12) + 12) % 12);
}

export function getScaleMidiFromDegree(
  root: KeyRoot,
  scale: ScaleType,
  degree: number,
  baseOctave = 4
): number {
  const intervals = SCALE_DEFINITIONS[scale].intervals;
  const rootMidi = (baseOctave + 1) * 12 + keyRootToPitchClass(root);
  const len = intervals.length;
  const wrappedOctaves = Math.floor(degree / len);
  const index = ((degree % len) + len) % len;
  return rootMidi + wrappedOctaves * 12 + intervals[index];
}

export interface ParsedChord {
  symbol: string;
  rootMidi: number; // in octave 3 or 4
  intervals: number[];
  bassMidi: number; // octave 2
  midis: number[];
}

export function parseChordSymbol(symbol: string, octave = 3): ParsedChord {
  const cleaned = symbol.trim();
  const match = cleaned.match(/^([A-G])([#b]?)(.*)$/i);
  if (!match) {
    const rootMidi = (octave + 1) * 12;
    return {
      symbol: cleaned || 'C',
      rootMidi,
      intervals: [0, 4, 7],
      bassMidi: rootMidi - 12,
      midis: [rootMidi, rootMidi + 4, rootMidi + 7],
    };
  }

  let letter = match[1].toUpperCase();
  const accidental = match[2] || '';
  const quality = (match[3] || '').trim();

  const baseMap: Record<string, number> = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11,
  };
  let pc = baseMap[letter] ?? 0;
  if (accidental === '#') pc = (pc + 1) % 12;
  if (accidental === 'b') pc = (pc + 11) % 12;

  const q = quality.toLowerCase();
  let intervals = [0, 4, 7];

  if (q.startsWith('dim7')) {
    intervals = [0, 3, 6, 9];
  } else if (q.startsWith('dim') || q.startsWith('°')) {
    intervals = [0, 3, 6];
  } else if (q.startsWith('aug') || q.startsWith('+')) {
    intervals = [0, 4, 8];
  } else if (q.startsWith('sus2')) {
    intervals = [0, 2, 7];
  } else if (q.startsWith('sus4') || q.startsWith('sus')) {
    intervals = [0, 5, 7];
  } else if (q.startsWith('maj7') || q.startsWith('△7')) {
    intervals = [0, 4, 7, 11];
  } else if (q.startsWith('m7b5')) {
    intervals = [0, 3, 6, 10];
  } else if (q.startsWith('m7') || q.startsWith('min7')) {
    intervals = [0, 3, 7, 10];
  } else if (q.startsWith('madd9') || q.startsWith('m9')) {
    intervals = [0, 3, 7, 10, 14];
  } else if (q.startsWith('m') && !q.startsWith('maj')) {
    intervals = [0, 3, 7];
  } else if (q.startsWith('7')) {
    intervals = [0, 4, 7, 10];
  } else if (q.startsWith('add9')) {
    intervals = [0, 4, 7, 14];
  } else if (q.startsWith('9')) {
    intervals = [0, 4, 7, 10, 14];
  } else if (q.startsWith('5')) {
    intervals = [0, 7, 12];
  }

  const rootMidi = (octave + 1) * 12 + pc;
  const bassMidi = octave * 12 + pc;
  return {
    symbol: cleaned,
    rootMidi,
    intervals,
    bassMidi,
    midis: intervals.map((i) => rootMidi + i),
  };
}

export function getDiatonicChords(root: KeyRoot, scale: ScaleType): Array<{
  roman: string;
  symbol: string;
  midis: number[];
}> {
  const intervals = SCALE_DEFINITIONS[scale].intervals;
  const rootPc = keyRootToPitchClass(root);
  const romansUpper = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  if (intervals.length < 7) {
    // Build usable chords from scale tones
    return intervals.map((interval, i) => {
      const pc = (rootPc + interval) % 12;
      const third = intervals[(i + 2) % intervals.length] + (i + 2 >= intervals.length ? 12 : 0) - interval;
      const suffix = third === 3 ? 'm' : '';
      const symbol = `${NOTE_NAMES_SHARP[pc]}${suffix}`;
      return {
        roman: romansUpper[i] || `${i + 1}`,
        symbol,
        midis: [60 + pc, 60 + pc + (third === 3 ? 3 : 4), 60 + pc + 7],
      };
    });
  }

  return intervals.map((interval, i) => {
    const pc = (rootPc + interval) % 12;
    const thirdInt =
      intervals[(i + 2) % 7] + (i + 2 >= 7 ? 12 : 0) - interval;
    const fifthInt =
      intervals[(i + 4) % 7] + (i + 4 >= 7 ? 12 : 0) - interval;

    let suffix = '';
    let roman = romansUpper[i];
    if (thirdInt === 3 && fifthInt === 6) {
      suffix = 'dim';
      roman = `${roman.toLowerCase()}°`;
    } else if (thirdInt === 3) {
      suffix = 'm';
      roman = roman.toLowerCase();
    } else if (thirdInt === 4 && fifthInt === 8) {
      suffix = 'aug';
      roman = `${roman}+`;
    }

    const symbol = `${NOTE_NAMES_SHARP[pc]}${suffix}`;
    return {
      roman,
      symbol,
      midis: [48 + pc, 48 + pc + thirdInt, 48 + pc + fifthInt],
    };
  });
}

export interface ProgressionPreset {
  id: string;
  name: string;
  mood: string;
  chordsByRoman: string[];
  getChords: (root: KeyRoot, scale: ScaleType) => string[];
}

function degreeToChord(root: KeyRoot, scale: ScaleType, degree: number, forceQuality?: string): string {
  const diatonic = getDiatonicChords(root, scale);
  const idx = ((degree % diatonic.length) + diatonic.length) % diatonic.length;
  const base = diatonic[idx].symbol;
  if (!forceQuality) return base;
  const match = base.match(/^([A-G]#?)/);
  return `${match ? match[1] : base}${forceQuality}`;
}

export const PROGRESSION_PRESETS: ProgressionPreset[] = [
  {
    id: 'pop_classic',
    name: 'Pop / Épico Universal',
    mood: 'Alegre y memorable',
    chordsByRoman: ['I', 'V', 'vi', 'IV'],
    getChords: (r, s) => [
      degreeToChord(r, s, 0),
      degreeToChord(r, s, 4),
      degreeToChord(r, s, 5),
      degreeToChord(r, s, 3),
    ],
  },
  {
    id: 'latino_urbano',
    name: 'Urbano / Reguetón / Bachata',
    mood: 'Romántico y bailable',
    chordsByRoman: ['i', 'VI', 'III', 'VII'],
    getChords: (r, s) => [
      degreeToChord(r, s, 0, 'm'),
      degreeToChord(r, s, 5, ''),
      degreeToChord(r, s, 2, ''),
      degreeToChord(r, s, 6, ''),
    ],
  },
  {
    id: 'caribe_alegre',
    name: 'Caribe / Merengue / Cumbia',
    mood: 'Festivo y directo',
    chordsByRoman: ['I', 'IV', 'V', 'I'],
    getChords: (r, s) => [
      degreeToChord(r, s, 0, ''),
      degreeToChord(r, s, 3, ''),
      degreeToChord(r, s, 4, '7'),
      degreeToChord(r, s, 0, ''),
    ],
  },
  {
    id: 'jazz_251',
    name: 'Jazz / Lo-Fi II-V-I',
    mood: 'Sofisticado y suave',
    chordsByRoman: ['iim7', 'V7', 'Imaj7', 'VIm7'],
    getChords: (r, s) => [
      degreeToChord(r, s, 1, 'm7'),
      degreeToChord(r, s, 4, '7'),
      degreeToChord(r, s, 0, 'maj7'),
      degreeToChord(r, s, 5, 'm7'),
    ],
  },
  {
    id: 'andaluz_flamenco',
    name: 'Cadencia Andaluza / Flamenco',
    mood: 'Apasionado y dramático',
    chordsByRoman: ['i', 'VII', 'VI', 'V7'],
    getChords: (r, s) => [
      degreeToChord(r, s, 0, 'm'),
      degreeToChord(r, s, 6, ''),
      degreeToChord(r, s, 5, ''),
      degreeToChord(r, s, 4, '7'),
    ],
  },
  {
    id: 'cinematic_minor',
    name: 'Cinematográfica / Emotiva',
    mood: 'Amplia y emotiva',
    chordsByRoman: ['i', 'iv', 'VI', 'V'],
    getChords: (r, s) => [
      degreeToChord(r, s, 0, 'm'),
      degreeToChord(r, s, 3, 'm'),
      degreeToChord(r, s, 5, ''),
      degreeToChord(r, s, 4, ''),
    ],
  },
];

let noteIdSeq = 1;
export function makeNoteId(prefix = 'n'): string {
  noteIdSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${noteIdSeq.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function generateChordTrackFromProgression(
  progression: string[],
  bars: number,
  timeSignature: TimeSignature,
  style: 'block' | 'offbeat' | 'montuno' | 'arp' | 'stab' | 'bachata' | 'pad' | 'strum' = 'block'
): NoteEvent[] {
  const stepsPerBar = getStepsPerBar(timeSignature);
  const notes: NoteEvent[] = [];
  if (progression.length === 0) return notes;

  for (let bar = 0; bar < bars; bar++) {
    const symbol = progression[bar % progression.length];
    const parsed = parseChordSymbol(symbol, 3);
    const barStart = bar * stepsPerBar;

    if (style === 'pad' || style === 'block') {
      parsed.midis.forEach((midi) => {
        notes.push({
          id: makeNoteId('ch'),
          midi,
          startStep: barStart,
          durationSteps: style === 'pad' ? stepsPerBar - 0.25 : stepsPerBar / 2 - 0.25,
          velocity: style === 'pad' ? 0.58 : 0.72,
        });
      });
      if (style === 'block') {
        parsed.midis.forEach((midi) => {
          notes.push({
            id: makeNoteId('ch'),
            midi,
            startStep: barStart + Math.floor(stepsPerBar / 2),
            durationSteps: stepsPerBar / 2 - 0.25,
            velocity: 0.62,
          });
        });
      }
    } else if (style === 'offbeat') {
      // Reggae / ska skank
      const hits = stepsPerBar === 16 ? [2, 6, 10, 14] : [2, 5, 8, 11];
      hits.forEach((h) => {
        parsed.midis.forEach((midi) => {
          notes.push({
            id: makeNoteId('ch'),
            midi: midi + 12,
            startStep: barStart + h,
            durationSteps: 1.1,
            velocity: 0.65,
          });
        });
      });
    } else if (style === 'stab') {
      const hits = stepsPerBar === 16 ? [0, 3, 6, 10, 14] : [0, 4, 8];
      hits.forEach((h) => {
        parsed.midis.forEach((midi) => {
          notes.push({
            id: makeNoteId('ch'),
            midi,
            startStep: barStart + h,
            durationSteps: 1.2,
            velocity: h === 0 ? 0.8 : 0.62,
          });
        });
      });
    } else if (style === 'montuno') {
      const hits = stepsPerBar === 16 ? [0, 3, 6, 8, 11, 14] : [0, 3, 6, 9];
      hits.forEach((h, idx) => {
        const tone = parsed.midis[idx % parsed.midis.length] + (idx % 2 === 1 ? 12 : 0);
        notes.push({
          id: makeNoteId('ch'),
          midi: Math.min(84, tone),
          startStep: barStart + h,
          durationSteps: 1.5,
          velocity: 0.72,
        });
      });
    } else if (style === 'bachata') {
      const seq = [0, 1, 2, 1, 2, 0, 1, 2];
      seq.forEach((toneIdx, idx) => {
        const step = barStart + idx * (stepsPerBar / 8);
        if (step < barStart + stepsPerBar) {
          notes.push({
            id: makeNoteId('ch'),
            midi: parsed.midis[toneIdx % parsed.midis.length] + 12,
            startStep: step,
            durationSteps: 1.4,
            velocity: idx % 4 === 0 ? 0.78 : 0.62,
          });
        }
      });
    } else if (style === 'strum') {
      const hits = stepsPerBar === 16 ? [0, 6, 10, 12] : [0, 4, 8];
      hits.forEach((h) => {
        parsed.midis.forEach((midi, idx) => {
          notes.push({
            id: makeNoteId('ch'),
            midi,
            startStep: barStart + h + idx * 0.15,
            durationSteps: 2.2,
            velocity: 0.68 - idx * 0.04,
          });
        });
      });
    } else {
      // arp
      for (let i = 0; i < Math.min(8, stepsPerBar); i++) {
        const midi = parsed.midis[i % parsed.midis.length] + (i >= 4 ? 12 : 0);
        notes.push({
          id: makeNoteId('ch'),
          midi: Math.min(84, midi),
          startStep: barStart + i * 2,
          durationSteps: 1.75,
          velocity: i % 2 === 0 ? 0.7 : 0.55,
        });
      }
    }
  }
  return notes;
}

export function generateBassTrackFromProgression(
  progression: string[],
  bars: number,
  timeSignature: TimeSignature,
  style:
    | 'root'
    | 'tumbao'
    | 'dembow'
    | 'walking'
    | 'eighth'
    | 'arpeggio'
    | 'syncopated'
    | 'logdrum'
    | 'pedal' = 'root'
): NoteEvent[] {
  const stepsPerBar = getStepsPerBar(timeSignature);
  const notes: NoteEvent[] = [];
  if (progression.length === 0) return notes;

  for (let bar = 0; bar < bars; bar++) {
    const symbol = progression[bar % progression.length];
    const parsed = parseChordSymbol(symbol, 3);
    const root = parsed.bassMidi;
    const fifth = root + 7;
    const octaveUp = root + 12;
    const barStart = bar * stepsPerBar;

    if (style === 'tumbao') {
      notes.push({ id: makeNoteId('bs'), midi: root, startStep: barStart, durationSteps: 2.5, velocity: 0.85 });
      if (stepsPerBar >= 16) {
        notes.push({ id: makeNoteId('bs'), midi: fifth, startStep: barStart + 6, durationSteps: 2, velocity: 0.78 });
        notes.push({ id: makeNoteId('bs'), midi: octaveUp, startStep: barStart + 12, durationSteps: 2.5, velocity: 0.82 });
      } else {
        notes.push({ id: makeNoteId('bs'), midi: fifth, startStep: barStart + 6, durationSteps: 2, velocity: 0.78 });
      }
    } else if (style === 'dembow') {
      const hits = stepsPerBar === 16 ? [0, 3, 6, 8, 11, 14] : [0, 3, 6, 9];
      hits.forEach((h, i) => {
        notes.push({
          id: makeNoteId('bs'),
          midi: i % 3 === 2 ? fifth : root,
          startStep: barStart + h,
          durationSteps: 1.5,
          velocity: i % 2 === 0 ? 0.9 : 0.72,
        });
      });
    } else if (style === 'walking') {
      const stepDur = stepsPerBar / 4;
      const walk = [root, root + (parsed.intervals[1] ?? 4), fifth, root + 10];
      walk.forEach((midi, i) => {
        notes.push({
          id: makeNoteId('bs'),
          midi,
          startStep: barStart + i * stepDur,
          durationSteps: stepDur - 0.25,
          velocity: 0.78,
        });
      });
    } else if (style === 'eighth') {
      for (let i = 0; i < stepsPerBar; i += 2) {
        notes.push({
          id: makeNoteId('bs'),
          midi: i === stepsPerBar - 2 ? fifth : root,
          startStep: barStart + i,
          durationSteps: 1.4,
          velocity: i % 4 === 0 ? 0.85 : 0.68,
        });
      }
    } else if (style === 'syncopated') {
      const hits = stepsPerBar === 16 ? [0, 3, 6, 10, 14] : [0, 4, 8];
      hits.forEach((h, i) => {
        notes.push({
          id: makeNoteId('bs'),
          midi: i === 2 ? fifth : i === 4 ? octaveUp : root,
          startStep: barStart + h,
          durationSteps: 1.6,
          velocity: 0.84,
        });
      });
    } else if (style === 'logdrum') {
      const hits = stepsPerBar === 16 ? [0, 6, 10, 13, 15] : [0, 4, 7, 10];
      hits.forEach((h, i) => {
        notes.push({
          id: makeNoteId('bs'),
          midi: i % 2 === 1 ? root + 5 : root,
          startStep: barStart + h,
          durationSteps: 1.5,
          velocity: 0.92,
        });
      });
    } else if (style === 'arpeggio') {
      const seq = [root, root + (parsed.intervals[1] ?? 4), fifth, octaveUp];
      seq.forEach((midi, i) => {
        const s = barStart + i * Math.floor(stepsPerBar / 4);
        notes.push({
          id: makeNoteId('bs'),
          midi,
          startStep: s,
          durationSteps: 2.2,
          velocity: 0.78,
        });
      });
    } else if (style === 'pedal') {
      notes.push({
        id: makeNoteId('bs'),
        midi: root,
        startStep: barStart,
        durationSteps: stepsPerBar - 0.5,
        velocity: 0.8,
      });
    } else {
      // root
      notes.push({
        id: makeNoteId('bs'),
        midi: root,
        startStep: barStart,
        durationSteps: stepsPerBar / 2 - 0.5,
        velocity: 0.86,
      });
      notes.push({
        id: makeNoteId('bs'),
        midi: fifth,
        startStep: barStart + Math.floor(stepsPerBar / 2),
        durationSteps: stepsPerBar / 2 - 0.5,
        velocity: 0.74,
      });
    }
  }
  return notes;
}

export function generateSuggestedMelody(
  root: KeyRoot,
  scale: ScaleType,
  bars: number,
  timeSignature: TimeSignature,
  density: 'simple' | 'equilibrada' | 'activa' = 'equilibrada'
): NoteEvent[] {
  const stepsPerBar = getStepsPerBar(timeSignature);
  const scaleLen = SCALE_DEFINITIONS[scale].intervals.length;
  const notes: NoteEvent[] = [];

  const motifSteps =
    density === 'simple'
      ? stepsPerBar === 16
        ? [0, 4, 8, 12]
        : [0, 4, 8]
      : density === 'activa'
        ? stepsPerBar === 16
          ? [0, 2, 4, 6, 8, 10, 12, 14]
          : [0, 2, 4, 6, 8, 10]
        : stepsPerBar === 16
          ? [0, 3, 6, 8, 12, 14]
          : [0, 3, 6, 9];

  // Create a memorable 2-bar motif and vary it slightly across bars
  const baseDegrees: number[] = motifSteps.map((_, idx) => {
    if (idx === 0) return 0;
    const step = Math.floor(Math.random() * 5) - 1; // -1..3
    return Math.max(0, Math.min(scaleLen + 2, idx + step));
  });

  for (let bar = 0; bar < bars; bar++) {
    const barStart = bar * stepsPerBar;
    const isResolve = bar === bars - 1;
    motifSteps.forEach((stepInBar, idx) => {
      if (bar % 2 === 1 && idx === motifSteps.length - 1 && Math.random() > 0.65) {
        return; // breath space
      }
      let degree = baseDegrees[idx];
      if (bar % 2 === 1 && idx > 0) {
        degree = Math.max(0, Math.min(scaleLen + 2, degree + (idx % 2 === 0 ? 1 : -1)));
      }
      if (isResolve && idx >= motifSteps.length - 1) {
        degree = 0;
      }
      const nextStep = motifSteps[idx + 1] ?? stepsPerBar;
      const dur = Math.max(0.75, Math.min(3.5, (nextStep - stepInBar) - 0.2));
      notes.push({
        id: makeNoteId('ml'),
        midi: getScaleMidiFromDegree(root, scale, degree, 4),
        startStep: barStart + stepInBar,
        durationSteps: dur,
        velocity: idx === 0 ? 0.85 : 0.72,
      });
    });
  }
  return notes;
}

export function trackColor(trackId: MelodicTrackId | 'drums'): string {
  switch (trackId) {
    case 'melody':
      return '#2DD4BF'; // turquoise
    case 'chords':
      return '#8B5CF6'; // violet
    case 'bass':
      return '#38BDF8'; // sky
    case 'drums':
      return '#F59E0B'; // amber
  }
}
