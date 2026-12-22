export type ModuleId =
  | 'inicio'
   |'intelligence'
  | 'composer'
  | 'rhythm'
  | 'chords'
  | 'lyrics'
  | 'instruments'
  | 'library'
  | 'export'
  | 'rights'
  | 'ideas';

export type TrackId = 'melody' | 'chords' | 'bass' | 'drums';
export type MelodicTrackId = 'melody' | 'chords' | 'bass';

export type KeyRoot =
  | 'C'
  | 'C#'
  | 'D'
  | 'D#'
  | 'E'
  | 'F'
  | 'F#'
  | 'G'
  | 'G#'
  | 'A'
  | 'A#'
  | 'B';

export type ScaleType =
  | 'mayor'
  | 'menor'
  | 'menor_armonica'
  | 'dorica'
  | 'frigia'
  | 'pentatonica_mayor'
  | 'pentatonica_menor'
  | 'hijaz'
  | 'blues';

export type TimeSignature = '4/4' | '3/4' | '6/8';

export type InstrumentTimbre =
  | 'synth_lead'
  | 'electric_piano'
  | 'warm_pad'
  | 'pluck'
  | 'brass'
  | 'marimba'
  | 'nylon_guitar'
  | 'deep_bass'
  | 'acid_bass'
  | 'fm_bell'
  | 'organ'
  | 'flute';

export type DrumVoiceId = 'kick' | 'snare' | 'hihat' | 'clap' | 'perc1' | 'perc2';

export interface NoteEvent {
  id: string;
  midi: number; // 24..96
  startStep: number; // in 16th-note (or subdivision) steps
  durationSteps: number; // >= 0.5
  velocity: number; // 0.1..1
}

export interface DrumStep {
  active: boolean;
  accent: boolean; // boosts velocity
}

export interface DrumTrack {
  id: DrumVoiceId;
  name: string;
  shortLabel: string;
  pitch: number; // multiplier 0.5..2
  volume: number; // 0..1
  muted: boolean;
  steps: DrumStep[]; // length = 16 (or 12 for 3/4, 6/8)
}

export interface TrackMixer {
  id: TrackId;
  name: string;
  volume: number; // 0..1
  pan: number; // -1..1
  muted: boolean;
  solo: boolean;
  octaveShift: number; // -2..2
  durationScale: number; // 0.3..2.0
  attack: number; // 0.005..0.5 s
  release: number; // 0.04..1.5 s
  timbre: InstrumentTimbre;
}

export interface MasterEffects {
  masterVolume: number; // 0..1
  reverbMix: number; // 0..1
  reverbDecay: number; // 0.4..4.0 s
  delayMix: number; // 0..1
  delayTimeBeats: number; // 0.25, 0.375, 0.5, 0.75, 1
  delayFeedback: number; // 0..0.75
  filterType: 'lowpass' | 'highpass' | 'bandpass';
  filterFrequency: number; // 200..18000 Hz
  filterQ: number; // 0.5..10
  eqLow: number; // -12..12 dB
  eqMid: number; // -12..12 dB
  eqHigh: number; // -12..12 dB
}

export type LyricSectionType = 'intro' | 'verso' | 'precoro' | 'coro' | 'puente' | 'outro';

export interface LyricSection {
  id: string;
  type: LyricSectionType;
  label: string;
  text: string;
}

export interface RightsRecord {
  id: string;
  element: string;
  origin: string;
  license: string;
  notes: string;
  date: string;
}

export interface FutureIdea {
  id: string;
  title: string;
  category: 'Audio' | 'Ritmos' | 'Interfaz' | 'Exportación' | 'Letras' | 'Otro';
  priority: 'Alta' | 'Media' | 'Baja';
  status: 'Pendiente' | 'En mente' | 'Hecho';
  notes: string;
  createdAt: string;
}

export interface MusicProject {
  id: string;
  title: string;
  genreId: string; // one of 24 genre ids or 'custom'
  genreLabel: string; // display name or custom genre
  customGenre: string;
  subgenre: string;
  bpm: number;
  keyRoot: KeyRoot;
  scale: ScaleType;
  timeSignature: TimeSignature;
  bars: number; // 2, 4, 8, 16
  mood: string;
  language: string;
  topic: string;
  chordProgression: string[];
  notes: Record<MelodicTrackId, NoteEvent[]>;
  drums: DrumTrack[];
  mixer: Record<TrackId, TrackMixer>;
  effects: MasterEffects;
  lyrics: LyricSection[];
  rhymingNotes: string;
  rights: RightsRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface GenrePreset {
  id: string;
  name: string;
  region: string;
  subgenres: string[];
  defaultSubgenre: string;
  bpm: number;
  keyRoot: KeyRoot;
  scale: ScaleType;
  timeSignature: TimeSignature;
  mood: string;
  description: string;
  instruments: string[];
  chordProgression: string[];
  drumNames: Record<DrumVoiceId, string>;
  drumPatterns: Record<DrumVoiceId, number[]>; // indices of active steps (0..15 or 0..11)
  drumAccents: Partial<Record<DrumVoiceId, number[]>>;
  timbres: Record<MelodicTrackId, InstrumentTimbre>;
  melodyPattern: Array<{ step: number; offset: number; dur: number; vel?: number }>; // offset = scale degree (0..10)
  bassStyle: 'root' | 'tumbao' | 'dembow' | 'walking' | 'eighth' | 'arpeggio' | 'syncopated' | 'logdrum' | 'pedal';
  chordStyle: 'block' | 'offbeat' | 'montuno' | 'arp' | 'stab' | 'bachata' | 'pad' | 'strum';
}

export interface GeminiIdeaResponse {
  titulos: string[];
  bpmSugerido: number;
  tonalidadSugerida: string;
  progresionAcordes: string[];
  instrumentosSugeridos: string[];
  estructuraSugerida: string[];
  letraOriginal: Array<{
    tipo: string;
    etiqueta: string;
    texto: string;
  }>;
  consejoProduccion: string;
}
