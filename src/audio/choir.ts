import type { MusicProject } from '../types/music';

export type ChoirMode = 'mixto' | 'hombres' | 'mujeres';
export type ChoirIntensity = 'suave' | 'fuerte';

export interface ChoirSettings {
  enabled: boolean;
  mode: ChoirMode;
  syllables: string;
  volume: number; // 0..100
  echo: number; // 0..100
  intensity: ChoirIntensity;
}

const KEY = 'nexo-voz-que-canta';
export const CHOIR_EVENT = 'nexo-choir-change';

export const DEFAULT_CHOIR: ChoirSettings = {
  enabled: false,
  mode: 'mixto',
  syllables: 'ah',
  volume: 70,
  echo: 45,
  intensity: 'fuerte',
};

export function loadChoir(): ChoirSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_CHOIR };
    return { ...DEFAULT_CHOIR, ...(JSON.parse(raw) as Partial<ChoirSettings>) };
  } catch {
    return { ...DEFAULT_CHOIR };
  }
}

export function saveChoir(next: ChoirSettings): ChoirSettings {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* solo en este aparato */ }
  try { window.dispatchEvent(new CustomEvent(CHOIR_EVENT, { detail: next })); } catch { /* sin ventana */ }
  return next;
}

export function parseSyllables(text: string): string[] {
  const clean = (text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const parts = clean.split(/[-\s,;]+/).map((p) => p.trim()).filter(Boolean);
  const vowels = parts.map((p) => {
    const m = p.match(/[aeiou]/);
    return m ? m[0] : 'a';
  });
  return vowels.length ? vowels : ['a'];
}

const FORMANTS: Record<string, [number, number, number]> = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [270, 2290, 3010],
  o: [570, 840, 2410],
  u: [300, 870, 2240],
};

function midiHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function singNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  settings: ChoirSettings,
  midi: number,
  start: number,
  duration: number,
  velocity: number,
  vowel: string,
): void {
  const dur = Math.max(0.12, duration);
  const strong = settings.intensity === 'fuerte';
  const master = ctx.createGain();
  const peak = (settings.volume / 100) * (strong ? 0.34 : 0.2) * Math.min(1, Math.max(0.25, velocity));
  master.gain.setValueAtTime(0.0001, start);
  master.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + Math.min(0.14, dur * 0.3));
  master.gain.setValueAtTime(Math.max(0.0002, peak * 0.85), Math.max(start + 0.02, start + dur - Math.min(0.18, dur * 0.35)));
  master.gain.exponentialRampToValueAtTime(0.0001, start + dur + 0.08);

  const formants = FORMANTS[vowel] || FORMANTS.a;
  const voiceBus = ctx.createGain();
  voiceBus.gain.value = 1;
  formants.forEach((freq, i) => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = i === 0 ? 4 : 7;
    const g = ctx.createGain();
    g.gain.value = i === 0 ? 1.15 : i === 1 ? 0.75 : 0.38;
    voiceBus.connect(filter);
    filter.connect(g);
    g.connect(master);
  });
  const body = ctx.createBiquadFilter();
  body.type = 'lowpass';
  body.frequency.value = settings.mode === 'hombres' ? 2400 : 3400;
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = 0.32;
  voiceBus.connect(body);
  body.connect(bodyGain);
  bodyGain.connect(master);

  master.connect(destination);
  const echoAmount = settings.echo / 100;
  if (echoAmount > 0.02) {
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.16;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.18 + echoAmount * 0.34;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2200;
    const wet = ctx.createGain();
    wet.gain.value = echoAmount * 0.5;
    master.connect(delay);
    delay.connect(damp);
    damp.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(destination);
  }

  const sections: Array<{ shift: number; count: number }> =
    settings.mode === 'hombres'
      ? [{ shift: -12, count: strong ? 5 : 4 }]
      : settings.mode === 'mujeres'
        ? [{ shift: 0, count: strong ? 5 : 4 }]
        : [{ shift: -12, count: 3 }, { shift: 0, count: 3 }];
  const detunes = [-11, -6, -2, 3, 7, 12];
  let voiceIndex = 0;
  sections.forEach((section) => {
    for (let i = 0; i < section.count; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = midiHz(midi + section.shift);
      osc.detune.value = detunes[voiceIndex % detunes.length];
      const vibrato = ctx.createOscillator();
      vibrato.type = 'sine';
      vibrato.frequency.value = 5 + (voiceIndex % 3) * 0.35;
      const vibratoGain = ctx.createGain();
      vibratoGain.gain.setValueAtTime(0, start);
      vibratoGain.gain.linearRampToValueAtTime(5.5, start + Math.min(0.45, dur));
      vibrato.connect(vibratoGain);
      vibratoGain.connect(osc.detune);
      const g = ctx.createGain();
      g.gain.value = 0.16 / Math.sqrt(section.count);
      osc.connect(g);
      g.connect(voiceBus);
      osc.start(start);
      vibrato.start(start);
      osc.stop(start + dur + 0.12);
      vibrato.stop(start + dur + 0.12);
      voiceIndex++;
    }
  });
}

function choirNotes(project: MusicProject) {
  const melody = (project.notes?.melody || []).filter((n) => n && typeof n.midi === 'number');
  if (melody.length) return [...melody].sort((a, b) => a.startStep - b.startStep);
  return [...(project.notes?.chords || [])].sort((a, b) => a.startStep - b.startStep);
}

export function triggerChoirForStep(
  ctx: BaseAudioContext,
  destination: AudioNode,
  project: MusicProject,
  step: number,
  startTime: number,
  stepDuration: number,
): void {
  const settings = loadChoir();
  if (!settings.enabled) return;
  const notes = choirNotes(project);
  const syllables = parseSyllables(settings.syllables);
  notes.forEach((note, index) => {
    if (note.startStep !== step) return;
    singNote(ctx, destination, settings, note.midi, startTime, note.durationSteps * stepDuration, note.velocity || 0.8, syllables[index % syllables.length]);
  });
}

export function scheduleChoirOffline(
  ctx: BaseAudioContext,
  destination: AudioNode,
  project: MusicProject,
  stepDuration: number,
  cycleSteps: number,
  loops: number,
): void {
  const settings = loadChoir();
  if (!settings.enabled) return;
  const notes = choirNotes(project).filter((n) => n.startStep < cycleSteps);
  const syllables = parseSyllables(settings.syllables);
  for (let loop = 0; loop < Math.max(1, loops); loop++) {
    const offset = loop * cycleSteps * stepDuration;
    notes.forEach((note, index) => {
      singNote(
        ctx,
        destination,
        settings,
        note.midi,
        offset + note.startStep * stepDuration + 0.02,
        note.durationSteps * stepDuration,
        note.velocity || 0.8,
        syllables[index % syllables.length],
      );
    });
  }
}
